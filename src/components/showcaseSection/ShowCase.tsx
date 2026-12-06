import { useState, useEffect } from "react";
import showcase from "./showcase.json";
import "../../styles/showcase.scss";

function ShowCase() {
  const [currentSlide, setCurrentSlide] = useState<number>(0);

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
          src={showcase[currentSlide].image}
          alt=""
        />

        <div className="showcase-content">
          <span className="showcase-brand">WEAR</span>

          <div className="showcase-text">
            <h2>{showcase[currentSlide].title}</h2>
            <p>{showcase[currentSlide].description}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

export default ShowCase;
