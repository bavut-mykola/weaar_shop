import { useState, useEffect } from "react";
import showcase from "./showcase.json";
import "../../styles/showcase.scss";

function ShowCase({ language }: { language: "en" | "uk" }) {
  const [currentSlide, setCurrentSlide] = useState<number>(0);
  const slide = showcase[currentSlide];
  const { title, description } = slide.text[language];

  useEffect(() => {
    const interval = setInterval(() => {
      if (currentSlide === showcase.length - 1) {
        return;
      }

      setCurrentSlide((prev) => {
        if (prev === showcase.length - 1) {
          return 0;
        } else {
          return prev + 1;
        }
      });
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  return (
    <section className="showcase">
      <div className="showcase-slide" key={currentSlide}>
        <img
          className="showcase-image"
          src={slide.image}
          alt=""
        />

        <div className="showcase-content">
          <span className="showcase-brand">WEAR</span>

          <div className="showcase-text">
            <h2>{title}</h2>
            <p>{description}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

export default ShowCase;
