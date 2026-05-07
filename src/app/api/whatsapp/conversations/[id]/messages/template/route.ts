import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { sendMessage } from '@/lib/whatsapp/client';
import { triggerPusherEvent } from '@/lib/pusher';
import { newId } from '@/lib/utils';
import { auth } from '@/lib/auth';
import { buildTemplateComponents } from '@/lib/whatsapp/template-build';
import type { TemplateRow } from '@/types/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth().catch(() => null);
  const supabase = getAdminClient();
  const body = await req.json().catch(() => ({}));
  const templateId = String(body.templateId ?? '').trim();
  const variables: Record<string, string> = body.variables ?? {};
  if (!templateId) return NextResponse.json({ error: 'templateId required' }, { status: 400 });

  const { data: conversation } = await supabase
    .from('whatsapp_conversations')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (!conversation) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });

  const { data: template } = await supabase
    .from('whatsapp_templates')
    .select('*')
    .eq('id', templateId)
    .maybeSingle<TemplateRow>();
  if (!template) return NextResponse.json({ error: 'Template not found' }, { status: 404 });
  if (template.status !== 'APPROVED') {
    return NextResponse.json({ error: 'Template is not APPROVED' }, { status: 400 });
  }
  if (Object.keys(variables).length < (template.variable_count ?? 0)) {
    return NextResponse.json({ error: `Need ${template.variable_count} variables` }, { status: 400 });
  }

  const { components, renderedBody } = buildTemplateComponents({ template, variables });
  const to = conversation.contact_phone.replace(/^\+/, '');

  const result = await sendMessage({
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: template.name,
      language: { code: template.language },
      components,
    },
  });
  if (result.error) return NextResponse.json({ error: result.error.message }, { status: 502 });
  const wamid = result.messages?.[0]?.id ?? null;

  const senderName = session?.user?.name ?? 'Agent';
  const messageRowId = newId('msg');
  const { data: msgRow, error: insErr } = await supabase
    .from('whatsapp_messages')
    .insert({
      id: messageRowId,
      conversation_id: id,
      whatsapp_msg_id: wamid,
      direction: 'outbound',
      sender_name: senderName,
      body: renderedBody,
      status: 'sent',
      is_read: true,
    })
    .select('*')
    .single();
  if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });

  await supabase
    .from('whatsapp_conversations')
    .update({
      last_message: renderedBody,
      last_message_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  await triggerPusherEvent(`conversation-${id}`, 'whatsapp:new_message', msgRow);
  await triggerPusherEvent('whatsapp', 'whatsapp:conversation_updated', { conversationId: id });

  return NextResponse.json({ message: msgRow });
}
