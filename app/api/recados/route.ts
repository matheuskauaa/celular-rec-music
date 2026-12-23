import { NextResponse } from 'next/server';
import { listRemoteChurchRecados } from '@/lib/recados-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const data = await listRemoteChurchRecados();
  return NextResponse.json(data, {
    headers: {
      'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
    },
  });
}
