import type { CastId } from "@/lib/cast";
import type { BoardSpeed } from "@/lib/board/timing";
import type { QuizResult } from "@/lib/quiz/types";
import type { ChatAttachment, SourceRef } from "@/lib/stream-protocol";

export interface ToolStatus {
  id: string;
  name: string;
  label: string;
  done: boolean;
}

export type MessageStatus = "streaming" | "done" | "error" | "stopped";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: number;
  attachments?: ChatAttachment[];
  thinking?: string;
  tools?: ToolStatus[];
  sources?: SourceRef[];
  status?: MessageStatus;
  error?: string;
  feedback?: "up" | "down" | null;
  /** What the student did on a visual before writing this (for the teacher; not shown). */
  context?: string;
  /** Set on the student's message that reports an exam result (shown as a result card). */
  quizResult?: QuizResult;
}

export interface Chat {
  id: string;
  title: string;
  titled: boolean;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface Settings {
  model: string;
  reasoning: boolean;
  quiz: boolean;
  webSearch: boolean;
  bookIds: string[];
  studentName: string;
  askedName: boolean;
  /** Writing speed of the teacher's board. */
  boardSpeed: BoardSpeed;
  /** Sound effects in the full-screen exam. */
  quizSound: boolean;
  /** Which 3D character teaches the voice lessons (lib/cast.ts). */
  cast: CastId;
}
