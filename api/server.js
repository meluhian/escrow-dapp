const { createApp } = require("./index");

const PORT = process.env.PORT || 3001;
const app = createApp();

app.listen(PORT, () => {
  console.log(`Escrow API listening on http://localhost:${PORT}`);
  console.log(`RPC: ${process.env.RPC_URL || "http://127.0.0.1:8545"}`);
  console.log(`Contract: ${process.env.ESCROW_ADDRESS || "(not configured)"}`);
});
