# CampusZen Practice launch

The production site is [practice.campuszen.in](https://practice.campuszen.in/). This release changes the frontend only. It does not modify the company website, course enrollment or permissions.

## Publishing a course preview

Edit [the public catalog](../src/public/catalog.js). Add one entry with a stable lowercase slug, public name, category, existing icon key, summary and short topic descriptions. Use only approved marketing information. Keep student names, private course records, questions, answers and lesson files out of this file. The first four previews reflect the programs listed on the [company site](https://www.campuszen.in/). A preview does not guarantee a seat or grant access.

Run `npm run build`. The build checks the home page, each preview, the sitemap and crawler rules. Deploy the entire dist folder using the existing frontend workflow. Keep the generated /learn/*.html paths intact. Serve actual files before the single-page app fallback. Invalidate the CloudFront cache after publishing.

## Search launch checklist

1. Confirm the root and every URL in [sitemap.xml](https://practice.campuszen.in/sitemap.xml) return HTTP 200 and have their own HTML title, heading, canonical URL and description even with JavaScript disabled. Verify [robots.txt](https://practice.campuszen.in/robots.txt) returns plain text and the sitemap is XML. Before this release both URLs returned the app shell.
2. In [Search Console](https://search.google.com/search-console), use a verified domain property covering the practice subdomain or verify the exact HTTPS prefix. Submit the sitemap and inspect the homepage and one preview with the live URL test. Check Google's selected canonical and rendered content. Request indexing after deployment.
3. Add a visible link named “CampusZen Practice” from the main CampusZen website to the practice homepage. Link relevant program pages to the corresponding previews. These links help visitors and crawlers discover the site.
4. Compare impressions, clicks, and queries over the following weeks. Track branded searches separately from topics such as Python DSA practice, Java coding interview preparation, quantitative aptitude practice and campus placement mock tests. Use real query data to improve course summaries. Ranking for broad words such as “practice” is not guaranteed.

The private application uses the existing login and permission checks. Its rendered pages set noindex. The CDN may initially serve the homepage as a fallback on private URLs, so keep those routes out of the sitemap. Indexing controls are not access controls.

Google Search Central covers [JavaScript rendering](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics), [site names](https://developers.google.com/search/docs/appearance/site-names), [sitemaps](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) and [recrawling](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl).
