import { Button } from "@openinary/design/button";
import { Input } from "@openinary/design/input";
import { Kbd } from "@openinary/design/kbd";
import { Search, X } from "lucide-react";
import { useRef, useState } from "react";

export default function InputSearch() {
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const clear = () => {
    setQuery("");
    input.current?.focus();
  };

  return (
    <Input
      ref={input}
      aria-label="Search files"
      placeholder="Search files"
      start={<Search />}
      end={query ? <Button variant="ghost" icon={<X />} aria-label="Clear" onClick={clear} /> : <Kbd keys="/" />}
      value={query}
      onValueChange={setQuery}
      className="w-64"
    />
  );
}
