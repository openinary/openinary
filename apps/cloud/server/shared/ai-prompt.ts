import { integrationPrompt } from "@openinary/site/integration-prompt";

/**
 * The Cloud integration prompt with placeholders instead of an account's
 * values: the openinary skill's integration guide
 * (skills/openinary/references/integrate.md), where the agent fills them from
 * the MCP tool get_account. Regenerate the file with
 * `tsx shared/skill-guide.test.ts --write`.
 */
export const skillIntegrateGuide = () =>
  `<!-- Generated from apps/cloud/server/shared/ai-prompt.ts. Do not edit. -->

Replace the placeholders with this account's values from the Openinary MCP
tool \`get_account\` (or the dashboard's Integrate page): <API_HOST>,
<DELIVERY_BASE>, <BUCKET_ID>.

If you opened this account during the agent setup, the values are the
provision answer's \`api_base\`, \`delivery_base\` and \`bucket_id\`, and
OPENINARY_API_KEY is already in the project's .env: in step 2, do not ask the
user for it. Only move it if the backend reads another env file.

${integrationPrompt({
  product: "cloud",
  apiBaseUrl: "<API_HOST>",
  deliveryBase: "<DELIVERY_BASE>",
  bucketId: "<BUCKET_ID>",
})}`;
