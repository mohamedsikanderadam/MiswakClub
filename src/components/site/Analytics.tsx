import Script from "next/script";
import { GA_MEASUREMENT_ID } from "@/lib/analytics";

/** GA4 loader. Renders nothing until a measurement id is configured. */
export function Analytics() {
  if (!GA_MEASUREMENT_ID) return null;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
        strategy="afterInteractive"
      />
      <Script id="ga4-init" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
var u = new URL(window.location.href);
if (u.pathname.startsWith('/reserve/')) {
  u.searchParams.delete('session_id');
  u.searchParams.delete('id');
}
gtag('config', '${GA_MEASUREMENT_ID}', { anonymize_ip: true, page_location: u.toString() });`}
      </Script>
    </>
  );
}
