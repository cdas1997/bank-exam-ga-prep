import type { Exam, PlanTask } from '@/lib/types';

function topicName(exam: Exam, key: string): string {
  return exam.course?.notes.byKey.get(key)?.title ?? exam.bank.topicByKey.get(key)?.name ?? key;
}

export function taskText(task: PlanTask, exam: Exam): string {
  switch (task.kind) {
    case 'learn':
      return `পড়ুন: ${topicName(exam, task.topic)}, তারপর ${task.practise}টি প্রশ্ন`;
    case 'drill':
      return `অনুশীলন: ${topicName(exam, task.topic)} — ${task.practise}টি প্রশ্ন`;
    case 'paper':
      return `পূর্ণ পেপার: ${exam.bank.setByN.get(task.set)?.label ?? `Mock ${task.set}`} (90 মিনিট), তারপর প্রতিটি ভুল দেখে নিন`;
    case 'section':
      return `সেকশনাল টেস্ট: ${exam.paper.sections.find((s) => s.group === task.section)?.name ?? task.section}`;
    case 'revise':
      return `ভুলগুলো আবার করুন: ${task.topics.map((t) => topicName(exam, t)).join(', ')}`;
  }
}
