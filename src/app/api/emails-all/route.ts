import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const filter = searchParams.get('filter') || 'all'; // 'all', 'today', 'unread'

    // Get all emails from all accounts
    const emails = await db.email.findMany({
      include: {
        attachments: true,
        folder: true,
        account: true,
      },
      orderBy: { receivedAt: 'desc' },
    });

    let filteredEmails = emails;

    // Apply filters
    if (filter === 'today') {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      
      filteredEmails = emails.filter(email => {
        const emailDate = new Date(email.receivedAt);
        return emailDate >= today && emailDate < tomorrow;
      });
    } else if (filter === 'unread') {
      filteredEmails = emails.filter(email => !email.isRead);
    }

    // Group emails by account
    const groupedEmails = filteredEmails.reduce((acc, email) => {
      if (!acc[email.accountId]) {
        acc[email.accountId] = [];
      }
      acc[email.accountId].push(email);
      return acc;
    }, {} as Record<string, typeof emails>);

    return NextResponse.json({
      emails: filteredEmails,
      groupedEmails,
      totalCount: filteredEmails.length,
      filter,
    });
  } catch (error) {
    console.error('Error fetching all emails:', error);
    return NextResponse.json(
      { error: 'Failed to fetch all emails' },
      { status: 500 }
    );
  }
}