import nodemailer from 'nodemailer';
import imaps from 'imap-simple';
import { db } from '@/lib/db';
import { EmailAccount, Email } from '@prisma/client';

interface EmailConfig {
  email: string;
  password: string;
  imapServer: string;
  imapPort: number;
  smtpServer: string;
  smtpPort: number;
  useSSL: boolean;
}

export class EmailService {
  static async createTransporter(account: EmailAccount) {
    return nodemailer.createTransport({
      host: account.smtpServer,
      port: account.smtpPort,
      secure: account.useSSL,
      auth: {
        user: account.email,
        pass: account.password,
      },
    });
  }

  static async sendEmail(
    account: EmailAccount,
    options: {
      to: string;
      subject: string;
      html?: string;
      text?: string;
      cc?: string;
      bcc?: string;
      attachments?: Array<{
        filename: string;
        content: Buffer | string;
        contentType?: string;
      }>;
    }
  ) {
    try {
      const transporter = await this.createTransporter(account);
      
      const result = await transporter.sendMail({
        from: account.email,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
        cc: options.cc,
        bcc: options.bcc,
        attachments: options.attachments,
      });

      // Save sent email to database
      const email = await db.email.create({
        data: {
          from: account.email,
          to: options.to,
          cc: options.cc,
          bcc: options.bcc,
          subject: options.subject,
          body: options.text || '',
          bodyHtml: options.html,
          isSent: true,
          isRead: true,
          accountId: account.id,
          senderId: account.id,
          messageId: result.messageId,
        },
      });

      return { success: true, email, messageId: result.messageId };
    } catch (error) {
      console.error('Error sending email:', error);
      throw error;
    }
  }

  static async connectToIMAP(account: EmailAccount) {
    try {
      const config = {
        imap: {
          user: account.email,
          password: account.password,
          host: account.imapServer,
          port: account.imapPort,
          tls: account.useSSL,
          authTimeout: 3000,
        },
      };

      const connection = await imaps.connect(config);
      return connection;
    } catch (error) {
      console.error('Error connecting to IMAP:', error);
      throw error;
    }
  }

  static async fetchEmails(account: EmailAccount, folder: string = 'INBOX', limit: number = 50) {
    try {
      // Set timeout for connection
      const connection = await Promise.race([
        this.connectToIMAP(account),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Connection timeout')), 3000)
        )
      ]);
      
      await connection.openBox(folder);
      
      const searchCriteria = ['ALL']; // Fetch all emails including read ones
      const fetchOptions = {
        bodies: ['HEADER', 'TEXT', '1'], // Fetch headers, text, and first HTML part
        markSeen: false,
        struct: true, // Enable structure parsing for multipart emails
      };

      const messages = await Promise.race([
        connection.search(searchCriteria, fetchOptions),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Search timeout')), 3000)
        )
      ]);
      
      // Limit to first 30 messages to avoid timeout
      const limitedMessages = messages.slice(0, 30);
      
      const emails = [];
      
      // Process messages in smaller batches to avoid blocking
      const batchSize = 10;
      for (let i = 0; i < limitedMessages.length; i += batchSize) {
        const batch = limitedMessages.slice(i, i + batchSize);
        
        for (const message of batch) {
          try {
            const header = message.parts.find((part: any) => part.which === 'HEADER');
            const text = message.parts.find((part: any) => part.which === 'TEXT');
            const htmlPart = message.parts.find((part: any) => part.which === '1');
            
            if (header) {
              const emailData = this.parseEmailHeader(header.body);
              let body = text ? this.decodeEmailText(text.body) : '';
              let bodyHtml = htmlPart ? this.decodeEmailText(htmlPart.body) : null;
              
              // Parse attachments from structure
              const attachments = this.parseAttachments(message.attributes.struct, message);
              
              // If no HTML found in part '1', try to extract from text part
              if (!bodyHtml && text) {
                bodyHtml = this.extractHtmlFromText(body);
              }
              
              // If still no HTML but text contains HTML tags, use text as HTML
              if (!bodyHtml && body && (body.includes('<') && body.includes('>'))) {
                bodyHtml = body;
              }

              // Check if email already exists using multiple criteria
              const existingEmail = await db.email.findFirst({
                where: {
                  accountId: account.id,
                  OR: [
                    { messageId: emailData.messageId },
                    {
                      // Combination of fields to identify duplicate emails
                      AND: [
                        { from: emailData.from },
                        { to: emailData.to },
                        { subject: emailData.subject },
                        { receivedAt: emailData.date }
                      ]
                    }
                  ]
                },
              });

              if (!existingEmail) {
                // Find or create folder
                let emailFolder = await db.emailFolder.findFirst({
                  where: {
                    accountId: account.id,
                    name: folder,
                  },
                });

                if (!emailFolder) {
                  emailFolder = await db.emailFolder.create({
                    data: {
                      name: folder,
                      accountId: account.id,
                    },
                  });
                }

                const email = await db.email.create({
                  data: {
                    messageId: emailData.messageId || null,
                    subject: emailData.subject,
                    from: emailData.from,
                    to: emailData.to,
                    cc: emailData.cc,
                    bcc: emailData.bcc,
                    body: body,
                    bodyHtml: bodyHtml,
                    accountId: account.id,
                    folderId: emailFolder.id,
                    receivedAt: emailData.date,
                    isRead: message.attributes.flags.includes('\\Seen'),
                  },
                });

                // Save attachments
                for (const attachment of attachments) {
                  await db.emailAttachment.create({
                    data: {
                      filename: attachment.filename,
                      size: attachment.size,
                      mimeType: attachment.mimeType,
                      content: attachment.content,
                      emailId: email.id,
                    },
                  });
                }

                emails.push(email);
              }
            }
          } catch (error) {
            console.error('Error processing message:', error);
            continue; // Skip this message and continue with others
          }
        }
      }

      connection.end();
      
      // Update last sync time
      await db.emailAccount.update({
        where: { id: account.id },
        data: { lastSyncAt: new Date() },
      });

      return emails;
    } catch (error) {
      console.error('Error fetching emails:', error);
      throw error;
    }
  }

  private static decodeEmailText(text: string): string {
    if (!text) return '';
    
    try {
      // Handle quoted-printable encoding
      if (text.includes('=?') || text.includes('=20') || text.includes('=3D')) {
        // Convert quoted-printable to UTF-8
        text = text.replace(/=([0-9A-F]{2})/gi, (_, hex) => 
          String.fromCharCode(parseInt(hex, 16))
        );
        
        // Handle MIME encoded words
        text = text.replace(/=\?UTF-8\?B\?([^?]+)\?=/gi, (_, base64) => 
          Buffer.from(base64, 'base64').toString('utf-8')
        );
        
        text = text.replace(/=\?UTF-8\?Q\?([^?]+)\?=/gi, (_, quoted) => {
          return quoted.replace(/=([0-9A-F]{2})/gi, (_, hex) => 
            String.fromCharCode(parseInt(hex, 16))
          );
        });
        
        // Handle GBK/GB2312 encoding
        text = text.replace(/=\?GBK\?B\?([^?]+)\?=/gi, (_, base64) => {
          try {
            return Buffer.from(base64, 'base64').toString('gbk');
          } catch (e) {
            return Buffer.from(base64, 'base64').toString('utf-8');
          }
        });
        
        text = text.replace(/=\?GB2312\?B\?([^?]+)\?=/gi, (_, base64) => {
          try {
            return Buffer.from(base64, 'base64').toString('gb2312');
          } catch (e) {
            return Buffer.from(base64, 'base64').toString('utf-8');
          }
        });
      }
      
      // Try to detect and convert from different encodings
      if (text.includes('�') || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text)) {
        // Try GBK/GB2312 encoding
        const gbkBuffer = Buffer.from(text, 'binary');
        try {
          text = gbkBuffer.toString('gbk');
        } catch (e) {
          try {
            text = gbkBuffer.toString('gb2312');
          } catch (e2) {
            try {
              text = gbkBuffer.toString('utf-8');
            } catch (e3) {
              // Final fallback to latin1
              text = gbkBuffer.toString('latin1');
            }
          }
        }
      }
      
      // Clean up any remaining problematic characters
      text = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFD]/g, '');
      
      return text;
    } catch (e) {
      console.error('Error decoding email text:', e);
      return text; // Return original text if decoding fails
    }
  }

  private static parseEmailHeader(header: any) {
    const from = this.parseAddress(header.from?.[0] || '');
    const to = this.parseAddressList(header.to || []);
    const cc = this.parseAddressList(header.cc || []);
    const bcc = this.parseAddressList(header.bcc || []);
    
    let subject = header.subject?.[0] || '';
    if (subject) {
      subject = this.decodeMimeWord(subject);
    }
    
    return {
      messageId: header['message-id']?.[0] || '',
      subject: subject,
      from: from,
      to: to.join(', '),
      cc: cc.join(', '),
      bcc: bcc.join(', '),
      date: header.date?.[0] ? new Date(header.date[0]) : new Date(),
      html: null,
    };
  }

  private static decodeMimeWord(encodedWord: string): string {
    if (!encodedWord) return '';
    
    try {
      // Handle MIME encoded words like =?UTF-8?B?...?= or =?GBK?B?...?=
      const mimeRegex = /=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi;
      return encodedWord.replace(mimeRegex, (match, charset, encoding, text) => {
        try {
          if (encoding.toUpperCase() === 'B') {
            // Base64 encoded
            const buffer = Buffer.from(text, 'base64');
            switch (charset.toUpperCase()) {
              case 'UTF-8':
                return buffer.toString('utf-8');
              case 'GBK':
              case 'GB2312':
                try {
                  return buffer.toString('gbk');
                } catch (e) {
                  return buffer.toString('utf-8');
                }
              case 'ISO-8859-1':
                return buffer.toString('latin1');
              default:
                return buffer.toString('utf-8');
            }
          } else if (encoding.toUpperCase() === 'Q') {
            // Quoted-printable encoded
            let decoded = text.replace(/=([0-9A-F]{2})/gi, (_, hex) => 
              String.fromCharCode(parseInt(hex, 16))
            );
            
            // Try to convert from the specified charset
            const buffer = Buffer.from(decoded, 'binary');
            switch (charset.toUpperCase()) {
              case 'UTF-8':
                return buffer.toString('utf-8');
              case 'GBK':
              case 'GB2312':
                try {
                  return buffer.toString('gbk');
                } catch (e) {
                  return buffer.toString('utf-8');
                }
              case 'ISO-8859-1':
                return buffer.toString('latin1');
              default:
                return buffer.toString('utf-8');
            }
          }
        } catch (e) {
          console.error('Error decoding MIME word:', e);
        }
        return match; // Return original if decoding fails
      });
    } catch (e) {
      console.error('Error in decodeMimeWord:', e);
      return encodedWord;
    }
  }

  private static parseAddress(addressStr: string): string {
    if (!addressStr) return '';
    
    // Simple email address parsing
    const emailRegex = /<([^>]+)>/;
    const match = addressStr.match(emailRegex);
    return match ? match[1] : addressStr;
  }

  private static parseAddressList(addressList: string[]): string[] {
    return addressList.map(addr => this.parseAddress(addr)).filter(addr => addr);
  }

  private static parseAttachments(struct: any, message: any): Array<{
    filename: string;
    size: number;
    mimeType: string;
    content: string;
  }> {
    const attachments = [];
    
    if (!struct) return attachments;
    
    const walk = (node: any) => {
      if (node.disposition && node.disposition.type === 'attachment') {
        const attachment = {
          filename: node.disposition.params.filename || 'unnamed',
          size: node.size || 0,
          mimeType: node.subtype ? `${node.type}/${node.subtype}` : 'application/octet-stream',
          content: '', // Will be fetched separately
        };
        attachments.push(attachment);
      }
      
      if (node.subParts) {
        node.subParts.forEach(walk);
      }
    };
    
    walk(struct);
    return attachments;
  }

  private static extractHtmlFromText(text: string): string | null {
    // Simple HTML extraction - look for HTML tags
    const htmlRegex = /<html[^>]*>[\s\S]*<\/html>/i;
    const match = text.match(htmlRegex);
    return match ? match[0] : null;
  }

  private static sanitizeHtml(html: string): string {
    // Basic HTML sanitization - remove potentially harmful content
    return html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<iframe[^>]*>[\s\S]*?<\/iframe>/gi, '')
      .replace(/javascript:/gi, '')
      .replace(/on\w+\s*=/gi, '');
  }

  static async getFolders(account: EmailAccount) {
    try {
      const connection = await this.connectToIMAP(account);
      const boxes = await connection.getBoxes();
      connection.end();
      
      return Object.keys(boxes);
    } catch (error) {
      console.error('Error getting folders:', error);
      throw error;
    }
  }

  static async markAsRead(emailId: string) {
    try {
      await db.email.update({
        where: { id: emailId },
        data: { isRead: true },
      });
    } catch (error) {
      console.error('Error marking email as read:', error);
      throw error;
    }
  }

  static async toggleStar(emailId: string) {
    try {
      const email = await db.email.findUnique({
        where: { id: emailId },
      });

      if (email) {
        await db.email.update({
          where: { id: emailId },
          data: { isStarred: !email.isStarred },
        });
      }
    } catch (error) {
      console.error('Error toggling star:', error);
      throw error;
    }
  }

  static async deleteEmail(emailId: string) {
    try {
      await db.email.delete({
        where: { id: emailId },
      });
    } catch (error) {
      console.error('Error deleting email:', error);
      throw error;
    }
  }
}