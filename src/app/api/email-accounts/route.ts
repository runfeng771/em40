import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { EmailService } from '@/lib/email';

export async function GET() {
  try {
    const accounts = await db.emailAccount.findMany({
      orderBy: { createdAt: 'desc' },
    });
    
    return NextResponse.json(accounts);
  } catch (error) {
    console.error('Error fetching email accounts:', error);
    return NextResponse.json(
      { error: 'Failed to fetch email accounts' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password, name, imapServer, imapPort, smtpServer, smtpPort, useSSL } = body;

    // Validate required fields
    if (!email || !password || !imapServer || !imapPort || !smtpServer || !smtpPort) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Check if account already exists
    const existingAccount = await db.emailAccount.findFirst({
      where: { email },
    });

    if (existingAccount) {
      return NextResponse.json(
        { error: 'Email account already exists' },
        { status: 400 }
      );
    }

    // Create new email account
    const account = await db.emailAccount.create({
      data: {
        email,
        password,
        name: name || email,
        imapServer,
        imapPort: parseInt(imapPort),
        smtpServer,
        smtpPort: parseInt(smtpPort),
        useSSL: useSSL !== false,
      },
    });

    // Test connection by fetching folders
    try {
      await EmailService.getFolders(account);
    } catch (error) {
      // If connection fails, delete the account and return error
      await db.emailAccount.delete({
        where: { id: account.id },
      });
      
      return NextResponse.json(
        { error: 'Failed to connect to email server. Please check your credentials.' },
        { status: 400 }
      );
    }

    return NextResponse.json(account);
  } catch (error) {
    console.error('Error creating email account:', error);
    return NextResponse.json(
      { error: 'Failed to create email account' },
      { status: 500 }
    );
  }
}