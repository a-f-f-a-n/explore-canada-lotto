function wireTicketImages(root) {
  root.querySelectorAll(".ticket-wrap img").forEach((image) => {
    const fallback = image.closest(".ticket-wrap").querySelector(".image-error");
    image.addEventListener("error", () => {
      image.hidden = true;
      fallback.hidden = false;
    });
    image.addEventListener("load", () => {
      image.hidden = false;
      fallback.hidden = true;
    });
    fallback.querySelector("button").addEventListener("click", () => {
      image.loading = "eager";
      const source = image.src;
      image.src = "";
      image.src = source;
    });
    if (image.complete && !image.naturalWidth) {
      image.hidden = true;
      fallback.hidden = false;
    }
  });
}
