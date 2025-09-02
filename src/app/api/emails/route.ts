import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { EmailService } from '@/lib/email';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const accountId = searchParams.get('accountId');
    const folder = searchParams.get('folder') || 'INBOX';
    const limit = parseInt(searchParams.get('limit') || '50');

    if (!accountId) {
      return NextResponse.json(
        { error: 'Account ID is required' },
        { status: 400 }
      );
    }

    // Get account
    const account = await db.emailAccount.findUnique({
      where: { id: accountId },
    });

    if (!account) {
      return NextResponse.json(
        { error: 'Account not found' },
        { status: 404 }
      );
    }

    // Fetch emails from database first
    const emails = await db.email.findMany({
      where: {
        accountId,
        folder: {
          name: folder,
        },
      },
      include: {
        attachments: true,
        folder: true,
      },
      orderBy: { receivedAt: 'desc' },
      take: limit,
    });

    // If no emails or last sync was more than 5 minutes ago, sync new emails
    const shouldSync = !account.lastSyncAt || 
      new Date().getTime() - account.lastSyncAt.getTime() > 5 * 60 * 1000;

    if (shouldSync) {
      try {
        const newEmails = await EmailService.fetchEmails(account, folder, limit);
        return NextResponse.json([...newEmails, ...emails]);
      } catch (syncError) {
        console.error('Error syncing emails:', syncError);
        // Return existing emails even if sync fails
        return NextResponse.json(emails);
      }
    }

    return NextResponse.json(emails);
  } catch (error) {
    console.error('Error fetching emails:', error);
    return NextResponse.json(
      { error: 'Failed to fetch emails' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { accountId, to, subject, html, text, cc, bcc } = body;

    if (!accountId || !to || !subject) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Get account
    const account = await db.emailAccount.findUnique({
      where: { id: accountId },
    });

    if (!account) {
      return NextResponse.json(
        { error: 'Account not found' },
        { status: 404 }
      );
    }

    // Send email
    const result = await EmailService.sendEmail(account, {
      to,
      subject,
      html,
      text,
      cc,
      bcc,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error sending email:', error);
    return NextResponse.json(
      { error: 'Failed to send email' },
      { status: 500 }
    );
  }
}