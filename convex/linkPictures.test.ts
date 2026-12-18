import { describe, expect, it } from "vitest";
import { picturesIn } from "./linkPictures";

describe("the picture for a link", () => {
  it("is the one the page names for previews, with the site's larger icon", () => {
    const html = `<html><head>
      <meta property="og:image" content="/img/lamp.jpg?w=1200&amp;h=630">
      <link rel="icon" href="/favicon-16.png">
      <link rel="apple-touch-icon" href="https://cdn.example.com/touch.png">
    </head></html>`;
    expect(picturesIn(html, "https://shop.example.com/lamps/a")).toEqual({
      image: "https://shop.example.com/img/lamp.jpg?w=1200&h=630",
      icon: "https://cdn.example.com/touch.png",
    });
  });

  it("falls back to the usual icon address, and reads attributes in either order or quote", () => {
    const html = `<meta content='https://a.example/p.png' name=twitter:image>`;
    expect(picturesIn(html, "https://a.example/x/y")).toEqual({ image: "https://a.example/p.png", icon: "https://a.example/favicon.ico" });
    expect(picturesIn("<p>nothing</p>", "https://a.example/x")).toEqual({ image: undefined, icon: "https://a.example/favicon.ico" });
  });

  it("asks for a plain-http picture securely when the page itself is secure", () => {
    const html = `<meta property="og:image" content="http://shop.example.com/cdn/cooler.png?width=1200">`;
    expect(picturesIn(html, "https://shop.example.com/p/cooler").image).toBe("https://shop.example.com/cdn/cooler.png?width=1200");
  });

  it("keeps nothing that is not a web address", () => {
    expect(picturesIn(`<meta property="og:image" content="javascript:alert(1)">`, "https://a.example/").image).toBeUndefined();
  });
});
