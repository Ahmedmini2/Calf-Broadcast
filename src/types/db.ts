export type ConversationStatus = 'OPEN' | 'RESOLVED' | 'BLOCKED';
export type MessageDirection = 'inbound' | 'outbound';
export type MessageStatus = 'sent' | 'delivered' | 'read' | 'failed';
export type TemplateStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'PAUSED' | 'DISABLED';
export type BroadcastStatus = 'DRAFT' | 'SCHEDULED' | 'SENDING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
export type RecipientStatus = 'PENDING' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';

export interface ConversationRow {
  id: string;
  contact_name: string;
  contact_phone: string;
  contact_avatar: string | null;
  last_message: string | null;
  last_message_at: string;
  unread_count: number;
  status: ConversationStatus;
  agent_id: string | null;
  tags: string[];
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface MessageRow {
  id: string;
  conversation_id: string;
  whatsapp_msg_id: string | null;
  direction: MessageDirection;
  sender_name: string | null;
  body: string | null;
  media_url: string | null;
  media_type: string | null;
  status: MessageStatus;
  is_read: boolean;
  created_at: string;
}

export interface TemplateButton {
  type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER';
  text: string;
  url?: string;
  phone?: string;
}

export interface TemplateRow {
  id: string;
  meta_id: string | null;
  name: string;
  language: string;
  category: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
  status: TemplateStatus;
  body: string;
  header: string | null;
  header_type: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | null;
  header_media_url: string | null;
  header_media_handle: string | null;
  footer: string | null;
  buttons: TemplateButton[] | null;
  variable_count: number;
  created_at: string;
  updated_at: string;
}

export interface BroadcastRow {
  id: string;
  name: string;
  template_id: string | null;
  template_vars: Record<string, string>;
  status: BroadcastStatus;
  total_count: number;
  sent_count: number;
  delivered_count: number;
  read_count: number;
  failed_count: number;
  scheduled_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_by_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface BroadcastRecipientRow {
  id: string;
  broadcast_id: string;
  phone: string;
  contact_name: string | null;
  status: RecipientStatus;
  whatsapp_msg_id: string | null;
  error: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  read_at: string | null;
  created_at: string;
}

export interface QuickReplyRow {
  id: string;
  shortcut: string;
  text: string;
  created_by: string | null;
  created_at: string;
}
