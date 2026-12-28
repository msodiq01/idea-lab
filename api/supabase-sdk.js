"use strict";

// Same-origin delivery for the pinned Supabase browser SDK.
// This avoids browser-side CDN/CORP blocking while keeping the upstream version fixed.
module.exports = async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).end("Method not allowed");
  }
  try {
    const upstream = await fetch("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/dist/umd/supabase.min.js", {
      method: req.method,
      headers: { "Accept": "application/javascript, */*" },
      signal: AbortSignal.timeout(15000)
    });
    if (!upstream.ok) {
      return res.status(502).setHeader("Cache-Control", "no-store").end("Supabase SDK upstream unavailable");
    }
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    if (req.method === "HEAD") return res.status(200).end();
    const body = Buffer.from(await upstream.arrayBuffer());
    return res.status(200).send(body);
  } catch (error) {
    return res.status(502).setHeader("Cache-Control", "no-store").end("Supabase SDK proxy failed");
  }
};
