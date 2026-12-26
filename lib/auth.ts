import { NextRequest } from "next/server";
import jwt, { JwtPayload } from "jsonwebtoken";

export function getUserId(req: NextRequest): string | null {
  const header = req.headers.get("authorization");
  let token: string | undefined;
  if (header && header.toLowerCase().startsWith("bearer ")) {
    token = header.slice(7).trim();
  }
  if (!token) token = req.cookies.get("token")?.value;
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as JwtPayload;
    return decoded?.id ? String(decoded.id) : null;
  } catch {
    return null;
  }
}
