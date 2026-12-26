import { NextRequest, NextResponse } from 'next/server';

function redirectToFallback(req: NextRequest) {
  return NextResponse.redirect(new URL('/finance?share_fallback=1', req.url), 303);
}

export async function GET(req: NextRequest) {
  return redirectToFallback(req);
}

export async function POST(req: NextRequest) {
  return redirectToFallback(req);
}
