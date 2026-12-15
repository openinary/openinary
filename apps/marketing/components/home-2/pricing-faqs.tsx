import { creditBuysLines, paidPlan } from "@/lib/pricing";
import { DOCS_URL } from "@openinary/site";

export const pricingFaqs = [
  {
    question: `What do I pay on ${paidPlan.name.toLowerCase()}?`,
    answer: `$${paidPlan.monthlyUsd} minimum usage a month, which includes $${paidPlan.creditUsd} of usage. After that, you only pay for extra usage, each resource at its listed price. A quiet month costs $${paidPlan.monthlyUsd} and nothing more.`,
  },
  {
    question: `What does $${paidPlan.creditUsd} of usage cover?`,
    answer: `Any mix of resources. Spent on one alone, it covers ${creditBuysLines.join(", or ")}.`,
  },
  {
    question: "What happens when the free plan runs out?",
    answer: "Nothing is billed. New transformations stop until the month resets, and what is already cached keeps being served. Past the CDN allowance, requests are refused too. Pay as you go lifts both.",
  },
  {
    question: "Can I trust the comparison with Cloudinary?",
    answer:
      "It's an estimate from public list prices and an average file size, not a quote. Cloudinary's plans also include things we don't have, like AI editing and a full asset library. If you use those, the cheaper bill isn't the right reason to move.",
  },
  {
    question: "Is self-hosting really free?",
    answer: (
      <>
        The software is, under the AGPL-3.0. You pay for your server, your storage and your own time. The <a href={`${DOCS_URL}/quickstart`}>quickstart</a> gets you running in one
        command.
      </>
    ),
  },
];
