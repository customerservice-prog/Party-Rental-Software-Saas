import NextAuth from "next-auth";
import { platformAuthOptions } from "@/lib/auth";

// Platform administrator sign-in. Separate endpoint and cookies from tenant
// staff sign-in (/api/auth) so both can be open in one browser.
const handler = NextAuth(platformAuthOptions);

export { handler as GET, handler as POST };
