import type { StorageProvider } from "@openinary/core/external-bucket";
import type * as React from "react";

// The S3-compatible providers the "Add a bucket" dialog knows, and how each
// one's endpoint follows from its region. This only saves typing it: the
// server decides which endpoints it accepts. Brand marks are from Simple Icons
// (CC0), Amazon has none there, so it shares the generic cloud with "Other".

export type ProviderId = StorageProvider;

type Provider = {
  id: ProviderId;
  label: string;
  /** What the first field asks for: a region, or R2's account id. */
  regionLabel: string;
  regionPlaceholder: string;
  /** The endpoint for a region, null when the SDK's default is right (AWS). */
  endpointFor: (region: string) => string | null;
  /** The region the API is sent, when the field holds something else. */
  regionSent?: (region: string) => string;
  icon: React.ReactNode;
};

const brand = (color: string, d: string) => (
  <svg viewBox="0 0 24 24" aria-hidden className="size-4" style={{ color }}>
    <path fill="currentColor" d={d} />
  </svg>
);

/** Solar "cloud" (bold duotone), the generic S3 mark. */
export const CloudIcon = ({ className = "size-4" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden className={className}>
    <path
      fill="currentColor"
      fillRule="evenodd"
      d="M22 14.353C22 17.472 19.442 20 16.286 20h-5.787a7.5 7.5 0 0 1 7.487-11.853q.119.422.17.868C20.392 9.78 22 11.881 22 14.353"
      clipRule="evenodd"
      opacity=".5"
    />
    <path
      fill="currentColor"
      d="M12.476 4C9.32 4 6.762 6.528 6.762 9.647c0 .69.125 1.35.354 1.962a4.4 4.4 0 0 0-.83-.08C3.919 11.53 2 13.426 2 15.765S3.919 20 6.286 20H10.5a7.5 7.5 0 0 1 7.487-11.853l-.047-.158C17.224 5.68 15.048 4 12.476 4"
    />
  </svg>
);

const generic = <CloudIcon className="size-4 text-ds-muted" />;

export const PROVIDERS: Provider[] = [
  {
    id: "aws",
    label: "Amazon S3",
    regionLabel: "Region",
    regionPlaceholder: "eu-west-3",
    endpointFor: () => null,
    icon: generic,
  },
  {
    id: "r2",
    label: "Cloudflare R2",
    regionLabel: "Account ID",
    regionPlaceholder: "Your Cloudflare account ID",
    endpointFor: (accountId) => `https://${accountId}.r2.cloudflarestorage.com`,
    regionSent: () => "auto",
    icon: brand(
      "#F38020",
      "M16.5088 16.8447c.1475-.5068.0908-.9707-.1553-1.3154-.2246-.3164-.6045-.499-1.0615-.5205l-8.6592-.1123a.1559.1559 0 0 1-.1333-.0713c-.0283-.042-.0351-.0986-.021-.1553.0278-.084.1123-.1484.2036-.1562l8.7359-.1123c1.0351-.0489 2.1601-.8868 2.5537-1.9136l.499-1.3013c.0215-.0561.0293-.1128.0147-.168-.5625-2.5463-2.835-4.4453-5.5499-4.4453-2.5039 0-4.6284 1.6177-5.3876 3.8614-.4927-.3658-1.1187-.5625-1.794-.499-1.2026.119-2.1665 1.083-2.2861 2.2856-.0283.31-.0069.6128.0635.894C1.5683 13.171 0 14.7754 0 16.752c0 .1748.0142.3515.0352.5273.0141.083.0844.1475.1689.1475h15.9814c.0909 0 .1758-.0645.2032-.1553l.12-.4268zm2.7568-5.5634c-.0771 0-.1611 0-.2383.0112-.0566 0-.1054.0415-.127.0976l-.3378 1.1744c-.1475.5068-.0918.9707.1543 1.3164.2256.3164.6055.498 1.0625.5195l1.8437.1133c.0557 0 .1055.0263.1329.0703.0283.043.0351.1074.0214.1562-.0283.084-.1132.1485-.204.1553l-1.921.1123c-1.041.0488-2.1582.8867-2.5527 1.914l-.1406.3585c-.0283.0713.0215.1416.0986.1416h6.5977c.0771 0 .1474-.0489.169-.126.1122-.4082.1757-.837.1757-1.2803 0-2.6025-2.125-4.727-4.7344-4.727",
    ),
  },
  {
    id: "b2",
    label: "Backblaze B2",
    regionLabel: "Region",
    regionPlaceholder: "us-west-004",
    endpointFor: (region) => `https://s3.${region}.backblazeb2.com`,
    icon: brand(
      "#E21E29",
      "M9.3108.0003c.6527 1.3502 1.5666 4.0812-1.3887 7.1738-1.8096 1.8796-3.078 3.8487-2.3496 6.0644.3642 1.1037 1.1864 2.5079 2.8867 2.7852.6107.1008 1.3425-.0006 1.7403-.1406 2.4538-.8544 2.098-3.4138 1.5546-5.0469-.07-.2129-.1915-.7333-.2363-.9238-.3726-1.6023.776-2.6562 1.129-3.8047.028-.0925.0534-.1819.0702-.2715.042-.21.067-.423.0781-.6387 0-1.8264-.9882-2.6303-1.7754-3.5996C10.1794.5643 9.3107.0003 9.3107.0003Zm6.2754 6.0175s-.709.3366-1.2188.8829c-.4454.4818-.8635.8789-1.2949 1.8593-.028.14-.0518.2863-.0742.4375-.2325 1.6416 1.1473 3.1446.7187 5.1895-.112.535-.3554.7123-.7812 1.6367-.5098 1.1065-.383 2.588.3594 3.5293.6723.8488 1.879 1.2321 3.0527.9492 2.1065-.5042 3.0646-2.2822 2.8965-4.2851-.1317-1.58-.8154-2.7536-2.754-4.961-.9607-1.0925-1.6072-2.409-1.5624-3.4062.1373-1.2074.6582-1.832.6582-1.832zM4.8928 15.1936c-.0222.0145-.0439.0614-.0586.1602a.0469.0469 0 0 1-.0059.0195v.01c-.1148.5406-.1649 1.823.1153 2.9687.353 1.4427 1.4175 3.902 4.412 5.129 2.5184 1.0336 5.718.5411 7.8497-1.627.5294-.5435.408-.4897-.4883-.2012v-.002c-1.1121.3558-3.5182.5463-4.7676-1-1.5239-1.8852-.4302-3.3633-1.3574-3.1504-3.6164.8348-5.2667-1.4657-5.5469-2.1016-.0023-.002-.0857-.2487-.1523-.205z",
    ),
  },
  {
    id: "hetzner",
    label: "Hetzner",
    regionLabel: "Location",
    regionPlaceholder: "fsn1",
    endpointFor: (region) => `https://${region}.your-objectstorage.com`,
    icon: brand(
      "#D50C2D",
      "M0 0v24h24V0H0zm4.602 4.025h2.244c.509 0 .716.215.716.717v5.64h8.883v-5.64c0-.509.215-.717.717-.717h2.229c.5 0 .71.23.724.717v14.516c0 .509-.215.717-.717.717h-2.23c-.51 0-.717-.215-.717-.717v-5.735H7.562v5.735c0 .516-.215.717-.716.717H4.602c-.51 0-.717-.208-.717-.717V4.742c0-.509.207-.717.717-.717z",
    ),
  },
  {
    id: "digitalocean",
    label: "DigitalOcean",
    regionLabel: "Region",
    regionPlaceholder: "nyc3",
    endpointFor: (region) => `https://${region}.digitaloceanspaces.com`,
    icon: brand(
      "#0080FF",
      "M12.04 0C5.408-.02.005 5.37.005 11.992h4.638c0-4.923 4.882-8.731 10.064-6.855a6.95 6.95 0 014.147 4.148c1.889 5.177-1.924 10.055-6.84 10.064v-4.61H7.391v4.623h4.61V24c7.86 0 13.967-7.588 11.397-15.83-1.115-3.59-3.985-6.446-7.575-7.575A12.8 12.8 0 0012.039 0zM7.39 19.362H3.828v3.564H7.39zm-3.563 0v-2.978H.85v2.978z",
    ),
  },
  {
    id: "wasabi",
    label: "Wasabi",
    regionLabel: "Region",
    regionPlaceholder: "us-east-1",
    endpointFor: (region) => `https://s3.${region}.wasabisys.com`,
    icon: brand(
      "#01CD3E",
      "M20.483 3.517A11.91 11.91 0 0 0 12 0a11.91 11.91 0 0 0-8.483 3.517A11.91 11.91 0 0 0 0 12a11.91 11.91 0 0 0 3.517 8.483A11.91 11.91 0 0 0 12 24a11.91 11.91 0 0 0 8.483-3.517A11.91 11.91 0 0 0 24 12a11.91 11.91 0 0 0-3.517-8.483Zm1.29 7.387-5.16-4.683-5.285 4.984-2.774 2.615V9.932l4.206-3.994 3.146-2.969c3.163 1.379 5.478 4.365 5.867 7.935zm-.088 2.828a10.632 10.632 0 0 1-1.025 2.951l-2.952-2.668v-3.87Zm-8.183-11.47-2.227 2.103-2.739 2.598v-4.17A9.798 9.798 0 0 1 12 2.155c.513 0 1.007.035 1.502.106zM6.398 13.891l-4.083-3.658a9.744 9.744 0 0 1 1.078-2.987L6.398 9.95zm0-9.968v3.129l-1.75-1.573a8.623 8.623 0 0 1 1.75-1.556Zm-4.189 9.102 5.284 4.736 5.302-4.983 2.74-2.598v3.817l-7.423 7.016a9.823 9.823 0 0 1-5.903-7.988Zm8.306 8.695 5.02-4.754v4.206a9.833 9.833 0 0 1-3.553.654c-.495 0-.99-.035-1.467-.106zm7.176-1.714v-3.11l1.714 1.555a9.604 9.604 0 0 1-1.714 1.555z",
    ),
  },
  {
    id: "other",
    label: "Other",
    regionLabel: "Region",
    regionPlaceholder: "auto",
    endpointFor: () => null,
    icon: generic,
  },
];

export const providerById = (id: string | null | undefined) =>
  PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[PROVIDERS.length - 1];
