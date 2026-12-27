import { completeAuthCallback } from "@/lib/supabase/complete-auth";

/** Token-hash landing path used by Supabase email templates (`/auth/confirm?token_hash=…&type=…`). */
export async function GET(request: Request) {
  return completeAuthCallback(request);
}
