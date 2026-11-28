import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

// Documents and invites are private: keep them out of search engines.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/", "/login"], disallow: ["/docs/", "/invite/"] },
    sitemap: `${SITE.url}/sitemap.xml`,
    host: SITE.url,
  };
}
