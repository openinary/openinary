"use client";

import { AuSplit, Sk } from "@openinary/dashboard";

import { useVersion } from "@/components/sidebar/version-display";

/** The signed-out frame of self-hosted: the instance's version on the right. */
export function SelfAuthSplit({ title, children }: { title: string; children: React.ReactNode }) {
  const version = useVersion();
  return (
    <AuSplit title={title} version={version} shot="/auth-shot.webp" foot={<span>© Openinary {new Date().getFullYear()}</span>}>
      {children}
    </AuSplit>
  );
}

/** The form's shape while the setup check runs. */
export function AuthSkeleton({ fields }: { fields: number }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Sk w={120} h={20} />
      <div className="au-stack" style={{ marginTop: 20 }}>
        {Array.from({ length: fields }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed shapes
          <div key={i} className="au-f">
            <Sk w={60} h={10} />
            <Sk w="100%" h={28} r={6} />
          </div>
        ))}
        <Sk w="100%" h={28} r={6} />
      </div>
    </div>
  );
}
