import { expect, it } from "vitest";
import { parseFeed, parseLite } from "../../supabase/functions/_shared/web";
it("liest Treffer und Nachrichten, ohne Werbung und interne Adressen", () => {
  const lite = `<a rel="nofollow" href="//duckduckgo.com/y.js?ad_domain=x.de" class='result-link'>Werbung</a>
    <a rel="nofollow" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.org%2Fa&amp;rut=1" class='result-link'>Bestes <b>Plugin</b> &amp; mehr</a><td class='result-snippet'>Ein <b>Test</b></td>
    <a rel="nofollow" href="http://127.0.0.1/x" class='result-link'>intern</a>`;
  expect(parseLite(lite)).toEqual([{ url: "https://example.org/a", title: "Bestes Plugin & mehr", snippet: "Ein Test" }]);
  const feed = "<rss><item><title>Kuba - DIE ZEIT</title><link>https://news.example.org/1</link><pubDate>Wed, 30 Dec 2026 12:32:31 GMT</pubDate></item><item><title><![CDATA[Preise]]></title><link>https://t.example.org/2</link><description>Mehr dazu</description></item></rss>";
  expect(parseFeed(feed)[0]).toMatchObject({ title: "Kuba - DIE ZEIT", snippet: expect.stringContaining("13:32") });
  expect(parseFeed(feed, 5, "tagesschau.de")[1]).toMatchObject({ title: "Preise – tagesschau.de", snippet: "Mehr dazu" });
});
