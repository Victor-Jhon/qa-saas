"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const publicTrackingPaths = new Set(["/", "/login"]);

export default function Analytics() {
  const pathname = usePathname();
  const previousPath = useRef(null);
  const configuredId = process.env.NEXT_PUBLIC_GTM_ID || "";
  const gtmId = /^GTM-[A-Z0-9]+$/.test(configuredId) ? configuredId : "";
  const shouldLoad = Boolean(gtmId && publicTrackingPaths.has(pathname));

  useEffect(() => {
    const oldPath = previousPath.current;
    previousPath.current = pathname;
    if (!gtmId || !publicTrackingPaths.has(pathname) || oldPath === null || oldPath === pathname) return;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: "qa_hub_virtual_page_view",
      page_path: pathname,
      page_title: document.title,
    });
  }, [gtmId, pathname]);

  if (!shouldLoad) return null;

  return (
    <>
      <Script id="qa-hub-gtm" strategy="afterInteractive">
        {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId}');`}
      </Script>
      <noscript>
        <iframe
          src={`https://www.googletagmanager.com/ns.html?id=${gtmId}`}
          height="0"
          width="0"
          style={{ display: "none", visibility: "hidden" }}
          title="Google Tag Manager"
        />
      </noscript>
    </>
  );
}
