import { BookOpen, Play, ShieldAlert, type LucideIcon } from "lucide-react";

export const examples: { question: string; hint: string; icon: LucideIcon }[] = [
  { question: "What does this project do?", hint: "Get the big picture first", icon: BookOpen },
  { question: "Where does the program start?", hint: "Find the first file to read", icon: Play },
  { question: "How are errors handled?", hint: "See what happens when it fails", icon: ShieldAlert },
];
