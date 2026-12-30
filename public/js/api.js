const newsContainer =
  document.querySelector("#news-track") || document.querySelector(".section2-2");

if (newsContainer) {
  fetch("/api/v1/news")
    .then((response) => {
      if (!response.ok) {
        throw new Error(`News API returned ${response.status}.`);
      }
      return response.json();
    })
    .then(({ articles }) => {
      if (!Array.isArray(articles)) {
        throw new Error("News API returned an invalid response.");
      }

      for (const article of articles) {
        const card = document.createElement("article");
        card.className = "section2-card-news";

        const imageWrapper = document.createElement("div");
        imageWrapper.className = "card-image-wrapper";
        imageWrapper.setAttribute("aria-hidden", "true");
        const badge = document.createElement("span");
        badge.className = "card-badge";
        badge.textContent = "Latest";
        imageWrapper.append(badge);

        const info = document.createElement("div");
        info.className = "section2infodiv";

        const title = document.createElement("h3");
        title.className = "section2-card-title";
        title.textContent = article.title;
        info.append(title);

        const description = document.createElement("p");
        description.className = "p00";
        description.textContent =
          article.description || "Read the full article for more details.";
        info.append(description);

        const source = document.createElement("p");
        source.className = "p11";
        source.textContent = `Source: ${article.source}`;
        info.append(source);

        const date = document.createElement("p");
        const publishedAt = new Date(article.publishedAt);
        date.textContent = `Date: ${
          Number.isNaN(publishedAt.getTime())
            ? "Date unavailable"
            : publishedAt.toLocaleDateString()
        }`;
        info.append(date);

        const readMore = document.createElement("a");
        readMore.className = "read-more-btn";
        readMore.href = article.url;
        readMore.target = "_blank";
        readMore.rel = "noopener noreferrer";
        readMore.textContent = "Read article";
        info.append(readMore);

        card.append(imageWrapper, info);
        newsContainer.append(card);
      }
    })
    .catch((error) => {
      console.error("Could not load education news.", error);
      newsContainer.textContent = "Latest news is currently unavailable.";
    });
}
