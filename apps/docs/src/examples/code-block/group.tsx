import { CodeBlockGroup } from "@openinary/design/code-block";

const url = "https://cdn.openinary.dev/upload";

export default function CodeBlockGroupExample() {
  return (
    <CodeBlockGroup
      label="Language"
      items={[
        {
          label: "cURL",
          code: `curl -X POST ${url} \\\n  -H "Authorization: Bearer $OPENINARY_API_KEY" \\\n  -F "files=@hero-banner.jpg"`,
        },
        {
          label: "JavaScript",
          code: `const body = new FormData();\nbody.append("files", file);\n\nawait fetch("${url}", { method: "POST", headers, body });`,
        },
        {
          label: "Python",
          code: `requests.post(\n    "${url}",\n    headers=headers,\n    files={"files": open("hero-banner.jpg", "rb")},\n)`,
        },
      ]}
    />
  );
}
