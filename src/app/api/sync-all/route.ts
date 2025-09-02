import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { EmailService } from '@/lib/email';

export async function POST(request: NextRequest) {
  try {
    // Get all active accounts
    const accounts = await db.emailAccount.findMany({
      where: { isActive: true },
    });

    if (accounts.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No accounts to sync',
        totalNewEmails: 0,
        results: [],
      });
    }

    const results = [];
    let totalNewEmails = 0;

    // Sync all accounts in parallel
    const syncPromises = accounts.map(async (account) => {
      try {
        const newEmails = await EmailService.fetchEmails(account, 'INBOX');
        results.push({
          accountId: account.id,
          email: account.email,
          success: true,
          newEmailsCount: newEmails.length,
          newEmails,
        });
        totalNewEmails += newEmails.length;
      } catch (error) {
        console.error(`Error syncing account ${account.email}:`, error);
        results.push({
          accountId: account.id,
          email: account.email,
          success: false,
          error: error.message,
          newEmailsCount: 0,
        });
      }
    });

    await Promise.all(syncPromises);

    return NextResponse.json({
      success: true,
      totalNewEmails,
      results,
    });
  } catch (error) {
    console.error('Error syncing all accounts:', error);
    return NextResponse.json(
      { error: 'Failed to sync all accounts' },
      { status: 500 }
    );
  }
}