'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Mail, 
  Send, 
  Inbox, 
  Star, 
  Trash2, 
  Plus, 
  Settings, 
  RefreshCw, 
  Search,
  User,
  Clock,
  Paperclip,
  MoreVertical,
  Eye,
  EyeOff
} from 'lucide-react';

interface EmailAccount {
  id: string;
  email: string;
  name?: string;
  isActive: boolean;
  lastSyncAt?: string;
}

interface Email {
  id: string;
  subject?: string;
  from: string;
  to: string;
  cc?: string;
  bcc?: string;
  body: string;
  bodyHtml?: string;
  isRead: boolean;
  isStarred: boolean;
  isDraft: boolean;
  isSent: boolean;
  receivedAt: string;
  attachments?: Array<{
    id: string;
    filename: string;
    size: number;
    mimeType: string;
  }>;
}

export default function EmailClient() {
  const [accounts, setAccounts] = useState<EmailAccount[]>([]);
  const [accountEmailCounts, setAccountEmailCounts] = useState<{[key: string]: number}>({});
  const [selectedAccount, setSelectedAccount] = useState<string>('');
  const [emails, setEmails] = useState<Email[]>([]);
  const [selectedEmail, setSelectedEmail] = useState<Email | null>(null);
  const [isComposing, setIsComposing] = useState(false);
  const [isAddingAccount, setIsAddingAccount] = useState(false);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [viewMode, setViewMode] = useState<'account' | 'all'>('account');
  const [allEmails, setAllEmails] = useState<Email[]>([]);
  const [emailFilter, setEmailFilter] = useState<'all' | 'today' | 'unread'>('all');

  // Compose email state
  const [composeData, setComposeData] = useState({
    from: '',
    to: '',
    subject: '',
    body: '',
    cc: '',
    bcc: '',
  });

  // Add account state
  const [accountData, setAccountData] = useState({
    email: '',
    password: '',
    name: '',
    imapServer: 'imap.email.cn',
    imapPort: '993',
    smtpServer: 'smtp.email.cn',
    smtpPort: '465',
    useSSL: true,
  });

  useEffect(() => {
    loadAccounts();
  }, []);

  const syncAllEmails = async () => {
    setSyncingAll(true);
    try {
      const response = await fetch('/api/sync-all', {
        method: 'POST',
      });
      const data = await response.json();
      if (data.success) {
        await loadAccounts();
        await loadAllEmails();
      }
    } catch (error) {
      console.error('Error syncing all emails:', error);
    } finally {
      setSyncingAll(false);
    }
  };

  const loadAllEmails = async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/emails-all?filter=${emailFilter}`);
      const data = await response.json();
      setAllEmails(data.emails);
    } catch (error) {
      console.error('Error loading all emails:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (viewMode === 'all') {
      loadAllEmails();
    }
  }, [viewMode, emailFilter]);

  useEffect(() => {
    if (selectedAccount && viewMode === 'account') {
      loadEmails();
    }
  }, [selectedAccount, viewMode]);

  const loadAccounts = async () => {
    try {
      const response = await fetch('/api/email-accounts');
      const data = await response.json();
      setAccounts(data);
      
      // Load email counts for each account
      const counts: {[key: string]: number} = {};
      for (const account of data) {
        try {
          const emailResponse = await fetch(`/api/emails?accountId=${account.id}`);
          const emails = await emailResponse.json();
          counts[account.id] = emails.length;
        } catch (error) {
          counts[account.id] = 0;
        }
      }
      setAccountEmailCounts(counts);
      
      if (data.length > 0) {
        setSelectedAccount(data[0].id);
      }
    } catch (error) {
      console.error('Error loading accounts:', error);
    }
  };

  const loadEmails = async () => {
    if (!selectedAccount) return;
    
    setLoading(true);
    try {
      const response = await fetch(`/api/emails?accountId=${selectedAccount}`);
      const data = await response.json();
      setEmails(data);
    } catch (error) {
      console.error('Error loading emails:', error);
    } finally {
      setLoading(false);
    }
  };

  const syncEmails = async () => {
    if (!selectedAccount) return;
    
    setSyncing(true);
    try {
      const response = await fetch('/api/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          accountId: selectedAccount,
        }),
      });
      const data = await response.json();
      if (data.success) {
        await loadEmails();
      }
    } catch (error) {
      console.error('Error syncing emails:', error);
    } finally {
      setSyncing(false);
    }
  };

  const sendEmail = async () => {
    if (!composeData.from || !composeData.to || !composeData.subject) {
      alert('请填写发件人、收件人和主题');
      return;
    }

    try {
      const response = await fetch('/api/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          accountId: composeData.from,
          to: composeData.to,
          subject: composeData.subject,
          html: composeData.body.includes('<') ? composeData.body : undefined,
          text: composeData.body,
          cc: composeData.cc,
          bcc: composeData.bcc,
        }),
      });

      if (response.ok) {
        setIsComposing(false);
        setComposeData({
          from: '',
          to: '',
          subject: '',
          body: '',
          cc: '',
          bcc: '',
        });
        await loadEmails();
        await loadAllEmails();
      } else {
        const data = await response.json();
        alert(data.error || '发送邮件失败');
      }
    } catch (error) {
      console.error('Error sending email:', error);
      alert('发送邮件失败，请检查网络连接');
    }
  };

  const addAccount = async () => {
    try {
      const response = await fetch('/api/email-accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(accountData),
      });

      const data = await response.json();

      if (response.ok) {
        setIsAddingAccount(false);
        setAccountData({
          email: '',
          password: '',
          name: '',
          imapServer: 'imap.email.cn',
          imapPort: '993',
          smtpServer: 'smtp.email.cn',
          smtpPort: '465',
          useSSL: true,
        });
        await loadAccounts(); // Refresh the accounts list
      } else {
        alert(data.error || '添加账号失败');
      }
    } catch (error) {
      console.error('Error adding account:', error);
      alert('添加账号失败，请检查网络连接');
    }
  };

  const toggleStar = async (emailId: string) => {
    try {
      await fetch(`/api/emails/${emailId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'toggleStar' }),
      });
      await loadEmails();
    } catch (error) {
      console.error('Error toggling star:', error);
    }
  };

  const markAsRead = async (emailId: string) => {
    try {
      await fetch(`/api/emails/${emailId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'markAsRead' }),
      });
      await loadEmails();
    } catch (error) {
      console.error('Error marking as read:', error);
    }
  };

  const deleteEmail = async (emailId: string) => {
    try {
      await fetch(`/api/emails/${emailId}`, {
        method: 'DELETE',
      });
      await loadEmails();
      setSelectedEmail(null);
    } catch (error) {
      console.error('Error deleting email:', error);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInHours = Math.abs(now.getTime() - date.getTime()) / (1000 * 60 * 60);
    
    if (diffInHours < 24) {
      return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    } else {
      return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
    }
  };

  const getInitials = (email: string) => {
    return email.charAt(0).toUpperCase();
  };

  const renderEmailContent = (email: Email) => {
    if (email.bodyHtml) {
      // Sanitize HTML before rendering
      const sanitizedHtml = email.bodyHtml
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<iframe[^>]*>[\s\S]*?<\/iframe>/gi, '')
        .replace(/javascript:/gi, '')
        .replace(/on\w+\s*=/gi, '');
      
      return (
        <div 
          className="prose prose-sm max-w-none"
          dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
        />
      );
    }
    
    return (
      <div className="whitespace-pre-wrap text-sm text-gray-700">
        {email.body}
      </div>
    );
  };

  return (
    <div className="flex h-screen bg-gradient-to-br from-slate-50 to-blue-50">
      {/* Sidebar */}
      <div className="w-64 bg-white border-r border-slate-200 shadow-sm flex flex-col">
        <div className="p-4 border-b border-slate-200 bg-gradient-to-r from-blue-600 to-blue-700 text-white">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center">
                <Mail className="h-5 w-5 text-white" />
              </div>
              <h1 className="text-xl font-bold text-white">邮件客户端</h1>
            </div>
            <div className="flex items-center space-x-2">
              <Button
                size="sm"
                onClick={syncAllEmails}
                disabled={syncingAll}
                className="bg-white/20 hover:bg-white/30 text-white border-white/30 rounded-full"
              >
                <RefreshCw className={`h-4 w-4 ${syncingAll ? 'animate-spin' : ''}`} />
                <span className="ml-2 text-xs">全部同步</span>
              </Button>
              <Button
                size="sm"
                onClick={() => setIsAddingAccount(true)}
                className="bg-white/20 hover:bg-white/30 text-white border-white/30 rounded-full"
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>
          
          <div className="flex items-center space-x-2 mb-4">
            <Button
              variant={viewMode === 'account' ? 'default' : 'secondary'}
              size="sm"
              onClick={() => setViewMode('account')}
              className={`rounded-full text-xs ${
                viewMode === 'account' 
                  ? 'bg-white text-blue-600' 
                  : 'bg-white/20 hover:bg-white/30 text-white border-white/30'
              }`}
            >
              账号视图
            </Button>
            <Button
              variant={viewMode === 'all' ? 'default' : 'secondary'}
              size="sm"
              onClick={() => setViewMode('all')}
              className={`rounded-full text-xs ${
                viewMode === 'all' 
                  ? 'bg-white text-blue-600' 
                  : 'bg-white/20 hover:bg-white/30 text-white border-white/30'
              }`}
            >
              总收件箱
            </Button>
          </div>
          
          <Button
            onClick={() => setIsComposing(true)}
            className="w-full bg-white text-blue-600 hover:bg-blue-50 rounded-full font-medium text-sm"
          >
            <Send className="h-4 w-4 mr-2" />
            撰写邮件
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="p-4">
            <Label className="text-sm font-semibold text-slate-700 mb-3 flex items-center">
              <User className="h-4 w-4 mr-2 text-blue-600" />
              邮箱账号
            </Label>
            <ScrollArea className="h-84"> {/* Increased from h-64 to h-84 */}
              {accounts.map((account) => (
                <div
                  key={account.id}
                  className={`p-3 rounded-xl cursor-pointer transition-all duration-200 mb-2 ${
                    selectedAccount === account.id && viewMode === 'account'
                      ? 'bg-gradient-to-r from-blue-100 to-blue-200 border border-blue-300 shadow-sm'
                      : 'hover:bg-slate-100 border border-transparent'
                  }`}
                  onClick={() => {
                    setSelectedAccount(account.id);
                    setViewMode('account');
                  }}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3 flex-1 min-w-0">
                      <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl flex items-center justify-center shadow-sm">
                        <span className="text-white font-bold text-sm">
                          {getInitials(account.email)}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {account.name || account.email}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {account.email}
                        </p>
                      </div>
                    </div>
                    <Badge 
                      variant="secondary" 
                      className="text-xs bg-blue-100 text-blue-700 border-blue-200"
                    >
                      {accountEmailCounts[account.id] || 0}
                    </Badge>
                  </div>
                </div>
              ))}
            </ScrollArea>
          </div>

          <Separator className="my-4" />

          <div className="p-4">
            <Label className="text-sm font-semibold text-slate-700 mb-3 flex items-center">
              <Inbox className="h-4 w-4 mr-2 text-blue-600" />
              文件夹
            </Label>
            <div className="space-y-1">
              {viewMode === 'all' && (
                <>
                  <div 
                    className="flex items-center justify-between p-3 rounded-xl bg-gradient-to-r from-blue-50 to-blue-100 border border-blue-200 cursor-pointer transition-all duration-200 hover:shadow-sm"
                    onClick={() => {
                      loadAllEmails(); // Reload all emails when clicking total inbox
                      setViewMode('all');
                    }}
                  >
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center">
                        <Inbox className="h-4 w-4 text-white" />
                      </div>
                      <span className="text-sm font-medium text-blue-700">总收件箱</span>
                    </div>
                    <Badge variant="secondary" className="text-xs bg-blue-100 text-blue-700 border-blue-200">
                      {allEmails.length}
                    </Badge>
                  </div>
                  <div 
                    className="flex items-center justify-between p-3 rounded-xl hover:bg-slate-100 cursor-pointer transition-all duration-200 border border-transparent"
                    onClick={() => {
                      const today = new Date();
                      today.setHours(0, 0, 0, 0);
                      const tomorrow = new Date(today);
                      tomorrow.setDate(tomorrow.getDate() + 1);
                      
                      const todayEmails = allEmails.filter(email => {
                        const emailDate = new Date(email.receivedAt);
                        return emailDate >= today && emailDate < tomorrow;
                      });
                      
                      setAllEmails(todayEmails);
                      setViewMode('all');
                    }}
                  >
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 bg-amber-500 rounded-lg flex items-center justify-center">
                        <Clock className="h-4 w-4 text-white" />
                      </div>
                      <span className="text-sm font-medium text-slate-700">今天的邮件</span>
                    </div>
                    <Badge variant="outline" className="text-xs bg-amber-50 text-amber-700 border-amber-200">
                      {allEmails.filter(email => {
                        const today = new Date();
                        today.setHours(0, 0, 0, 0);
                        const emailDate = new Date(email.receivedAt);
                        return emailDate >= today;
                      }).length}
                    </Badge>
                  </div>
                </>
              )}
              <div className="flex items-center space-x-3 p-3 rounded-xl hover:bg-slate-100 cursor-pointer transition-all duration-200 border border-transparent">
                <div className="w-8 h-8 bg-slate-500 rounded-lg flex items-center justify-center">
                  <Inbox className="h-4 w-4 text-white" />
                </div>
                <span className="text-sm font-medium text-slate-700">收件箱</span>
              </div>
              <div className="flex items-center space-x-3 p-3 rounded-xl hover:bg-slate-100 cursor-pointer transition-all duration-200 border border-transparent">
                <div className="w-8 h-8 bg-green-500 rounded-lg flex items-center justify-center">
                  <Send className="h-4 w-4 text-white" />
                </div>
                <span className="text-sm font-medium text-slate-700">已发送</span>
              </div>
              <div className="flex items-center space-x-3 p-3 rounded-xl hover:bg-slate-100 cursor-pointer transition-all duration-200 border border-transparent">
                <div className="w-8 h-8 bg-yellow-500 rounded-lg flex items-center justify-center">
                  <Star className="h-4 w-4 text-white" />
                </div>
                <span className="text-sm font-medium text-slate-700">已加星标</span>
              </div>
              <div className="flex items-center space-x-3 p-3 rounded-xl hover:bg-slate-100 cursor-pointer transition-all duration-200 border border-transparent">
                <div className="w-8 h-8 bg-red-500 rounded-lg flex items-center justify-center">
                  <Trash2 className="h-4 w-4 text-white" />
                </div>
                <span className="text-sm font-medium text-slate-700">垃圾箱</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Email List */}
      <div className="w-96 bg-white border-r border-gray-200 flex flex-col">
        <div className="p-4 border-b border-gray-200">
          <div className="flex items-center space-x-2 mb-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="搜索邮件..."
                className="pl-10 rounded-full"
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={syncEmails}
              disabled={syncing}
              className="rounded-full"
            >
              <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>

        <ScrollArea className="flex-1 max-h-[calc(100vh-200px)]"> {/* Added max-height and scroll */}
          {loading ? (
            <div className="p-4 text-center text-gray-500">
              加载中...
            </div>
          ) : (
            (viewMode === 'all' ? allEmails : emails)
              .sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime()) // Sort by time descending
              .map((email) => (
              <div
                key={email.id}
                className={`p-4 border-b border-gray-100 cursor-pointer hover:bg-gray-50 transition-colors ${
                  selectedEmail?.id === email.id ? 'bg-blue-50' : ''
                } ${!email.isRead ? 'bg-blue-50/30' : ''}`}
                onClick={() => setSelectedEmail(email)}
              >
                <div className="flex items-start space-x-3">
                  <Avatar className="h-8 w-8 flex-shrink-0">
                    <AvatarFallback className="text-sm">
                      {getInitials(email.from)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center space-x-2">
                        <p className="text-sm font-medium text-gray-900 truncate">
                          {email.from}
                        </p>
                        {viewMode === 'all' && (
                          <Badge variant="outline" className="text-xs">
                            {email.account?.name || email.account?.email}
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center space-x-1">
                        <span className="text-xs text-gray-500">
                          {formatDate(email.receivedAt)}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleStar(email.id);
                          }}
                          className="h-6 w-6 p-0"
                        >
                          <Star
                            className={`h-3 w-3 ${
                              email.isStarred ? 'fill-yellow-400 text-yellow-400' : 'text-gray-400'
                            }`}
                          />
                        </Button>
                      </div>
                    </div>
                    <p className="text-sm text-gray-900 font-medium truncate mb-1">
                      {email.subject || '无主题'}
                    </p>
                    <p className="text-sm text-gray-600 truncate">
                      {email.body.substring(0, 100)}...
                    </p>
                    {email.attachments && email.attachments.length > 0 && (
                      <div className="flex items-center mt-1">
                        <Paperclip className="h-3 w-3 text-gray-400 mr-1" />
                        <span className="text-xs text-gray-500">
                          {email.attachments.length} 个附件
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </ScrollArea>
      </div>

      {/* Email Content */}
      <div className="flex-1 bg-white flex flex-col">
        {selectedEmail ? (
          <div className="flex-1 flex flex-col">
            <div className="p-4 border-b border-gray-200">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-gray-900">
                  {selectedEmail.subject || '无主题'}
                </h2>
                <div className="flex items-center space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => toggleStar(selectedEmail.id)}
                    className="rounded-full"
                  >
                    <Star
                      className={`h-4 w-4 ${
                        selectedEmail.isStarred ? 'fill-yellow-400 text-yellow-400' : ''
                      }`}
                    />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => deleteEmail(selectedEmail.id)}
                    className="rounded-full"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              
              <div className="flex items-center space-x-3">
                <Avatar className="h-10 w-10">
                  <AvatarFallback>
                    {getInitials(selectedEmail.from)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {selectedEmail.from}
                      </p>
                      <p className="text-xs text-gray-500">
                        发送至：{selectedEmail.to}
                      </p>
                    </div>
                    <div className="text-xs text-gray-500">
                      {new Date(selectedEmail.receivedAt).toLocaleString('zh-CN')}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <ScrollArea className="flex-1 max-h-[calc(100vh-200px)] p-4"> {/* Added scroll area for email content */}
              <div className="max-w-4xl mx-auto">
                {renderEmailContent(selectedEmail)}
                
                {selectedEmail.attachments && selectedEmail.attachments.length > 0 && (
                  <div className="mt-6">
                    <h3 className="text-sm font-medium text-gray-700 mb-2">附件</h3>
                    <div className="space-y-2">
                      {selectedEmail.attachments.map((attachment) => (
                        <div
                          key={attachment.id}
                          className="flex items-center space-x-2 p-2 bg-gray-50 rounded-lg"
                        >
                          <Paperclip className="h-4 w-4 text-gray-400" />
                          <span className="text-sm text-gray-700">
                            {attachment.filename}
                          </span>
                          <Badge variant="secondary" className="text-xs">
                            {Math.round(attachment.size / 1024)} KB
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </ScrollArea>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-500">
            <div className="text-center">
              <Mail className="h-12 w-12 mx-auto mb-4 text-gray-300" />
              <p>选择一封邮件查看内容</p>
            </div>
          </div>
        )}
      </div>

      {/* Compose Email Dialog */}
      <Dialog open={isComposing} onOpenChange={setIsComposing}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>撰写新邮件</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="from">发件人</Label>
              <select
                id="from"
                value={composeData.from}
                onChange={(e) => setComposeData({ ...composeData, from: e.target.value })}
                className="w-full p-2 border border-gray-300 rounded-md"
              >
                <option value="">选择发件人账号</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name || account.email} ({account.email})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="to">收件人</Label>
              <Input
                id="to"
                value={composeData.to}
                onChange={(e) => setComposeData({ ...composeData, to: e.target.value })}
                placeholder="example@email.com"
              />
            </div>
            <div>
              <Label htmlFor="subject">主题</Label>
              <Input
                id="subject"
                value={composeData.subject}
                onChange={(e) => setComposeData({ ...composeData, subject: e.target.value })}
                placeholder="邮件主题"
              />
            </div>
            <div>
              <Label htmlFor="body">内容</Label>
              <Textarea
                id="body"
                value={composeData.body}
                onChange={(e) => setComposeData({ ...composeData, body: e.target.value })}
                placeholder="邮件内容..."
                rows={8}
              />
            </div>
            <div className="flex justify-end space-x-2">
              <Button variant="outline" onClick={() => setIsComposing(false)}>
                取消
              </Button>
              <Button onClick={sendEmail}>
                <Send className="h-4 w-4 mr-2" />
                发送
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Account Dialog */}
      <Dialog open={isAddingAccount} onOpenChange={setIsAddingAccount}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>添加邮箱账号</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="email">邮箱地址</Label>
              <Input
                id="email"
                value={accountData.email}
                onChange={(e) => setAccountData({ ...accountData, email: e.target.value })}
                placeholder="your@email.com"
              />
            </div>
            <div>
              <Label htmlFor="password">密码</Label>
              <Input
                id="password"
                type="password"
                value={accountData.password}
                onChange={(e) => setAccountData({ ...accountData, password: e.target.value })}
                placeholder="邮箱密码"
              />
            </div>
            <div>
              <Label htmlFor="name">显示名称（可选）</Label>
              <Input
                id="name"
                value={accountData.name}
                onChange={(e) => setAccountData({ ...accountData, name: e.target.value })}
                placeholder="您的姓名"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="imapServer">IMAP服务器</Label>
                <Input
                  id="imapServer"
                  value={accountData.imapServer}
                  onChange={(e) => setAccountData({ ...accountData, imapServer: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="imapPort">IMAP端口</Label>
                <Input
                  id="imapPort"
                  value={accountData.imapPort}
                  onChange={(e) => setAccountData({ ...accountData, imapPort: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="smtpServer">SMTP服务器</Label>
                <Input
                  id="smtpServer"
                  value={accountData.smtpServer}
                  onChange={(e) => setAccountData({ ...accountData, smtpServer: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="smtpPort">SMTP端口</Label>
                <Input
                  id="smtpPort"
                  value={accountData.smtpPort}
                  onChange={(e) => setAccountData({ ...accountData, smtpPort: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end space-x-2">
              <Button variant="outline" onClick={() => setIsAddingAccount(false)}>
                取消
              </Button>
              <Button onClick={addAccount}>
                添加账号
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}