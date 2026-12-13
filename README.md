# OllamaPulse Telemetry & Chat Dashboard

A real-time monitoring and chat dashboard for local LLM inference with [Ollama](https://ollama.com). OllamaPulse tracks total PC hardware utilization alongside exact per-process Ollama CPU, RAM, GPU compute, and VRAM consumption, logging token generation speeds (TPS) and inference metrics.

---

## Features

- **Real-Time Hardware Telemetry**: Live 1-second sampling of system CPU, RAM, GPU core utilization, temperature, power draw (watts), and VRAM.
- **Process-Level LLM Attribution**: Distinguishes overall system load from Ollama's specific CPU and VRAM usage.
- **VRAM Spill Detection**: Automatically detects when a model exceeds GPU VRAM and spills layers to system RAM (CPU offload), showing the exact spill amount and per-model GPU residency percentage.
- **Context Window Monitoring**: Displays the active context window size (in tokens) for each loaded model, pulled directly from Ollama's runtime state.
- **Reverse Proxy & Exact TPS Tracking**: Transparent reverse proxy on port `11435` intercepts `/api/generate` and `/api/chat` requests to capture exact token speeds (Tokens Per Second) and generation metrics.
- **Passive Spike Detection**: Automatically logs background inference sessions when interacting with Ollama directly (e.g., via CLI on port `11434`).
- **Interactive Chat Playground**: Built-in chat client with model picker, real-time token streaming, thinking process visualization (`<think>` blocks / reasoning models), and generation statistics.
- **Hardware Diagnostic Specialist Mode**: Toggleable system prompt injection that provides the model with live VRAM, spill status, context window, GPU core load, temperature, power, RAM, and historical TPS logs, turning the local model into an AI load & performance troubleshooting specialist.
- **Markdown (.md) Benchmark Report Export**: One-click download of comprehensive inference benchmark reports in formatted Markdown, containing hardware environments, executive summary metrics, per-model breakdowns, and detailed run logs. Also supports downloading individual run reports directly from the table.
- **History Management**: One-click "Clear History" button to purge previous inference runs from the SQLite database and UI in real time.
- **SQLite Historical Logging**: Persistent storage of inference history using SQLite (WAL mode).

---

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v22+; the backend uses Node.js's built-in `node:sqlite` module)
- [Ollama](https://ollama.com/) running locally on `http://127.0.0.1:11434`
- (Optional) NVIDIA GPU with `nvidia-smi` accessible for GPU power and temperature tracking

---

### Installation

1. Clone or open the repository.
2. Install all dependencies from the project root:

```bash
npm run install:all
```
   This installs dependencies for the root, backend, and frontend in one step.

---

### Running the Application

**Single Command (Recommended)** — Start both the backend proxy and frontend dashboard together:

```bash
npm run dev
```
   - Backend reverse proxy starts on `http://localhost:11435`.
   - Frontend dashboard starts on `http://localhost:5173`.

**Individual Services** — If you only need one service:

```bash
npm run dev:backend    # Backend only
npm run dev:frontend   # Frontend only
```

---

## Usage

### 1. In-Dashboard Chat
Use the built-in chat window to select any installed model and start prompting. Responses will stream in real time, displaying performance metrics (TPS, token counts, duration) and logging the session into the history table.

### 2. External Clients & SDKs (Proxy Mode)
Point external applications, scripts, or Web UIs to the OllamaPulse proxy on port `11435` instead of Ollama's default `11434` to capture exact token metrics:

```powershell
Invoke-RestMethod -Uri "http://localhost:11435/api/generate" -Method Post -ContentType "application/json" -Body '{"model": "qwen3.5:4b", "prompt": "Hello world!", "stream": false}'
```

### 3. CLI / Native Usage (Passive Spike Mode)
Interactions directly with Ollama on port `11434` (such as `ollama run <model>`) are automatically detected via hardware spikes and logged with peak CPU, GPU, and VRAM utilization.

---

## Build

To compile both services for production:

```bash
npm run build
```