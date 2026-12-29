import type { Metadata } from "next";
import "./globals.css";
import "./responsive.css";
export const metadata:Metadata={title:"ClientFlow | Client operations",description:"A workspace for client onboarding and document management."};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="en"><body>{children}</body></html>;
}
