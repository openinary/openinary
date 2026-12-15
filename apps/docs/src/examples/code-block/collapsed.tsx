import { CodeBlock } from "@openinary/design/code-block";

const code = `services:
  openinary:
    image: openinary/openinary:latest
    ports:
      - "3000:3000"
    environment:
      BETTER_AUTH_SECRET: \${BETTER_AUTH_SECRET}
      API_SECRET: \${API_SECRET}
      STORAGE_BUCKET_NAME: marketing-assets
    volumes:
      - db-data:/app/data
      - public-files:/app/public
      - cache-data:/app/cache
    restart: unless-stopped

volumes:
  db-data:
  public-files:
  cache-data:
`;

export default function CodeBlockCollapsed() {
  return <CodeBlock title="docker-compose.yml" language="YAML" code={code} lineNumbers collapseAfter={8} />;
}
