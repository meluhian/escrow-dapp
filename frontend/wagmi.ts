import { createConfig, http } from "wagmi";
import { sepolia, hardhat } from "wagmi/chains";
// Imported from @wagmi/core directly: the "wagmi/connectors" barrel also
// pulls in the Base Account connector, which drags in optional
// @x402 packages that are not installed and breaks the build.
import { injected } from "@wagmi/core";

export const config = createConfig({
  chains: [hardhat, sepolia],
  connectors: [injected()],
  transports: {
    [hardhat.id]: http("http://127.0.0.1:8545"),
    [sepolia.id]: http(),
  },
});
