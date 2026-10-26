import { io, type Socket } from 'socket.io-client';

export interface ConversationSocketHandlers {
  onMessageSent?: (payload: any) => void;
  onConversationUpdated?: (payload: any) => void;
}

class ConversationSocketService {
  private socket?: Socket;
  private channel?: string;

  connect(
    socketUrl: string,
    conversationId: string,
    handlers: ConversationSocketHandlers
  ): void {
    this.disconnect();
    this.channel = `conversation.${conversationId}`;
    this.socket = io(socketUrl, {
      transports: ['polling', 'websocket'],
      reconnection: true,
    });
    this.socket.on('connect', () =>
      this.socket?.emit('subscribe', this.channel)
    );
    this.socket.on('message.sent', handlers.onMessageSent ?? (() => undefined));
    this.socket.on(
      'conversation.updated',
      handlers.onConversationUpdated ?? (() => undefined)
    );
  }

  disconnect(): void {
    if (this.socket && this.channel)
      this.socket.emit('unsubscribe', this.channel);
    this.socket?.disconnect();
    this.socket = undefined;
    this.channel = undefined;
  }
}

export const conversationSocketService = new ConversationSocketService();
export default conversationSocketService;
