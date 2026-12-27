import { completeAuthCallback } from "@/lib/supabase/complete-auth";

export async function GET(request: Request) {
  return completeAuthCallback(request);
}
