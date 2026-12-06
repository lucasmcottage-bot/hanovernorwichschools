import { authClient } from './auth';

export type NexusFeedbackRating = 'up' | 'down' | 'report';

export async function submitNexusFeedback(args: {
  conversationId: string;
  messageId: string;
  rating: NexusFeedbackRating;
  question: string;
  answer: string;
}): Promise<boolean> {
  if (!authClient) return false;
  const { data } = await authClient.auth.getSession();
  const { error } = await authClient.from('nexus_feedback').insert({
    user_id: data.session?.user.id ?? null,
    conversation_id: args.conversationId,
    message_id: args.messageId,
    rating: args.rating,
    question_preview: args.question.slice(0, 2000),
    answer_preview: args.answer.slice(0, 4000),
  });
  return !error;
}
