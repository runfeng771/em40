import { NextResponse } from 'next/server';
import { initializeAccounts } from '@/lib/init-accounts';

export async function POST() {
  try {
    await initializeAccounts();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error initializing accounts:', error);
    return NextResponse.json(
      { error: 'Failed to initialize accounts' },
      { status: 500 }
    );
  }
}