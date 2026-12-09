const { createHmac, timingSafeEqual } = require("node:crypto");
const { isIP } = require("node:net");
const { ipKeyGenerator, rateLimit } = require("express-rate-limit");

function createAuthLimiter({
  path,
  windowMs,
  pool,
  isProduction,
  secret,
  limit = 5,
  bucketKey = path,
  useAccountId = false,
}) {
  const store = isProduction
    ? {
        prefix: bucketKey,
        async increment(key) {
          const {
            rows: [row],
          } = await pool.query(
            `INSERT INTO auth_rate_limits AS bucket (route, client_key, hits, expires_at)
             VALUES ($1, $2, 1, statement_timestamp() + $3::int * interval '1 millisecond')
             ON CONFLICT (route, client_key) DO UPDATE
             SET hits = CASE WHEN bucket.expires_at <= statement_timestamp() THEN 1
                             ELSE LEAST(bucket.hits + 1, $4::int + 1) END,
                 expires_at = CASE WHEN bucket.expires_at <= statement_timestamp()
                                   THEN EXCLUDED.expires_at ELSE bucket.expires_at END
             RETURNING hits, expires_at`,
            [bucketKey, key, windowMs, limit],
          );
          return { totalHits: row.hits, resetTime: row.expires_at };
        },
        async decrement(key) {
          await pool.query(
            "UPDATE auth_rate_limits SET hits = GREATEST(hits - 1, 0) WHERE route = $1 AND client_key = $2",
            [bucketKey, key],
          );
        },
        async resetKey(key) {
          await pool.query(
            "DELETE FROM auth_rate_limits WHERE route = $1 AND client_key = $2",
            [bucketKey, key],
          );
        },
      }
    : undefined;

  const limiter = rateLimit({
    windowMs,
    limit,
    store,
    keyGenerator: (req) => {
      if (useAccountId && req.session?.accountId) {
        return `account:${req.session.accountId}`;
      }

      return ipKeyGenerator(req.authRateLimitIp);
    },
    message: { message: "Too many attempts. Please try again later." },
  });

  return (req, res, next) => {
    if (isProduction) {
      if (!secret) {
        return res
          .status(503)
          .json({ message: "Authentication temporarily unavailable" });
      }
      const [timestamp, ip, signature, extra] = (
        req.get("x-wear-auth-client") || ""
      ).split(" ");
      if (
        extra !== undefined ||
        !/^\d{13}$/.test(timestamp) ||
        Math.abs(Date.now() - Number(timestamp)) > 60_000 ||
        !ip ||
        !isIP(ip) ||
        !/^[a-f0-9]{64}$/.test(signature)
      ) {
        return res
          .status(403)
          .json({ message: "Use the Wear Shop website to authenticate" });
      }
      const expected = createHmac("sha256", secret)
        .update(`${req.path}\n${timestamp}\n${ip}`)
        .digest();
      if (!timingSafeEqual(expected, Buffer.from(signature, "hex"))) {
        return res
          .status(403)
          .json({ message: "Use the Wear Shop website to authenticate" });
      }
      req.authRateLimitIp = ip;
    } else {
      req.authRateLimitIp = req.socket.remoteAddress;
    }

    return limiter(req, res, (error) => {
      if (!error) return next();
      console.error("Auth rate limit check failed", error.code || error.name);
      return res
        .status(503)
        .json({ message: "Authentication temporarily unavailable" });
    });
  };
}

module.exports = { createAuthLimiter };
