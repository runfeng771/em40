import { db } from '@/lib/db';

const accounts = [
  {
    email: 'Steven@HH.email.cn',
    password: 'KftcWviBjFcgnwfJ',
    name: 'Steven',
    imapServer: 'imap.email.cn',
    imapPort: 993,
    smtpServer: 'smtp.email.cn',
    smtpPort: 465,
    useSSL: true,
  },
  {
    email: '18@HH.email.cn',
    password: 'yuHKfnKvCqmw6HNN',
    name: 'Account 18',
    imapServer: 'imap.email.cn',
    imapPort: 993,
    smtpServer: 'smtp.email.cn',
    smtpPort: 465,
    useSSL: true,
  },
  {
    email: '168@HH.email.cn',
    password: 'KWf2YAGsPE5xWP3G',
    name: 'Account 168',
    imapServer: 'imap.email.cn',
    imapPort: 993,
    smtpServer: 'smtp.email.cn',
    smtpPort: 465,
    useSSL: true,
  },
  {
    email: '1688@HH.email.cn',
    password: '4kIYwAgzCsaGQBMT',
    name: 'Account 1688',
    imapServer: 'imap.email.cn',
    imapPort: 993,
    smtpServer: 'smtp.email.cn',
    smtpPort: 465,
    useSSL: true,
  },
  {
    email: 'BOSS@HH.email.cn',
    password: 'EwGEZHiEjuqsdQj9',
    name: 'BOSS',
    imapServer: 'imap.email.cn',
    imapPort: 993,
    smtpServer: 'smtp.email.cn',
    smtpPort: 465,
    useSSL: true,
  },
  {
    email: 'support@HH.email.cn',
    password: '76sbGb3kcryNP7jh',
    name: 'Support',
    imapServer: 'imap.email.cn',
    imapPort: 993,
    smtpServer: 'smtp.email.cn',
    smtpPort: 465,
    useSSL: true,
  },
  {
    email: '99@HH.email.cn',
    password: 'tX7Vv2AsFZ2dBFV6',
    name: 'Account 99',
    imapServer: 'imap.email.cn',
    imapPort: 993,
    smtpServer: 'smtp.email.cn',
    smtpPort: 465,
    useSSL: true,
  },
  {
    email: '520@HH.email.cn',
    password: 'ZSKpi62wtHKAqq2c',
    name: 'Account 520',
    imapServer: 'imap.email.cn',
    imapPort: 993,
    smtpServer: 'smtp.email.cn',
    smtpPort: 465,
    useSSL: true,
  },
];

export async function initializeAccounts() {
  for (const account of accounts) {
    try {
      await db.emailAccount.create({
        data: account,
      });
      console.log(`Created account: ${account.email}`);
    } catch (error) {
      if (error.code === 'P2002') {
        console.log(`Account ${account.email} already exists`);
      } else {
        console.error(`Error creating account ${account.email}:`, error);
      }
    }
  }
}