# RepoPilot 
### Understand. Navigate. Contribute.

**RepoPilot** is an open-source, AI-powered repository intelligence platform that helps developers understand unfamiliar codebases, explore software architecture, navigate source code, and identify contribution opportunities.

Instead of manually exploring hundreds of files, RepoPilot helps you understand how a project works through intelligent code analysis, interactive architecture visualizations, and an AI-powered repository assistant.

---

##  Why RepoPilot?

Understanding an unfamiliar codebase can be time-consuming, especially when working with large repositories or contributing to open-source projects.

RepoPilot aims to simplify this process by bringing repository analysis, architecture exploration, and AI-assisted code understanding into one platform.

**Our goal:** Make every codebase easier to understand and every developer more confident about contributing.

---

##  Key Features

### 1. Repository Upload & Analysis
- Upload repository ZIP files directly.
- Extract and analyze project files.
- Explore repository structure and source code.
- Understand how different parts of a project are organized.

### 2. AI-Powered Repository Assistant
- Ask questions about an uploaded codebase.
- Understand what specific files and modules do.
- Explore code functionality through natural-language questions.
- Get contextual explanations based on repository content.

### 3. Interactive Architecture Visualization
- Visualize repository architecture through interactive graphs.
- Explore relationships between project components.
- Understand how different modules connect.
- Navigate complex codebases visually.

### 4. Developer Intelligence
- Reduce the time required to understand unfamiliar repositories.
- Make code exploration more accessible.
- Support developers during onboarding and open-source contribution.

---

##  Application Preview

<img width="1917" height="903" alt="Screenshot 2026-12-21 200338" src="https://github.com/user-attachments/assets/66103e8b-923f-4f3c-9825-11214eda9cea" />
<img width="1917" height="907" alt="Screenshot 2026-12-21 200350" src="https://github.com/user-attachments/assets/7d94384b-4163-475f-8cae-0dbb129a97a0" />
<img width="1917" height="915" alt="Screenshot 2026-12-21 200406" src="https://github.com/user-attachments/assets/f4585687-fad0-491b-b7d1-3c5b6590f650" />

<img width="1917" height="912" alt="Screenshot 2026-12-21 200420" src="https://github.com/user-attachments/assets/1a7be174-e513-4af4-a6a0-131cb2db9f22" />

##  Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Styling | Tailwind CSS |
| Backend | Python, FastAPI |
| AI Integration | Ollama |
| AI Models | Local LLMs |
| Code Analysis | Repository parsing and analysis |
| Architecture Visualization | Interactive Graph Visualization |
| Version Control | Git & GitHub |

*The table describes the current project direction. Update it if your implementation uses different libraries or models.*

---

##  How It Works

```text
        Repository ZIP
              |
              v
      Repository Upload
              |
              v
       File Extraction
              |
              v
      Repository Analysis
              |
       +------+------+
       |             |
       v             v
  Code Analysis   Architecture
       |          Generation
       |             |
       v             v
   AI Assistant   Interactive
   Context        Graph
       |             |
       +------+------+
              |
              v
       Repository Insights
```

---

##  Getting Started

### Prerequisites

Before running RepoPilot, make sure you have:

- Python 3.12 or compatible project version
- Node.js and npm
- Git
- Ollama (if using local AI inference)

### 1. Clone the Repository

```bash
git clone https://github.com/viswajit-maker/repopilot.git
cd repopilot
```

### 2. Backend Setup

Create and activate a Python virtual environment:

```bash
conda create -n repopilot python=3.12 -y
conda activate repopilot
```

Install backend dependencies using the requirements file provided in the backend directory:

```bash
pip install -r requirements.txt
```

Start the backend using the command configured in your project.

### 3. Frontend Setup

Navigate to the frontend directory:

```bash
cd apps/dashboard
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

### 4. Local AI Setup

Install Ollama from:

https://ollama.com/

Download your configured local language model:

```bash
ollama pull qwen2.5-coder:7b
```

Start Ollama and configure the backend to use your local model.

> Note: Model names, environment variables, and startup commands should match your actual backend configuration.

---

##  Project Structure

```text
repopilot/
│
├── apps/
│   ├── api/
│   │   └── Backend application
│   │
│   └── dashboard/
│       └── Frontend application
│
├── packages/
│   └── Core repository analysis modules
│
├── docs/
│   └── Documentation and architecture
│
├── tests/
│   └── Test cases
│
├── examples/
│   └── Example repositories
│
├── README.md
├── CONTRIBUTING.md
├── LICENSE
└── .gitignore
```

*The structure above is illustrative. Adjust it to reflect the actual repository layout.*

---

##  Project Roadmap

RepoPilot is being developed incrementally, with a focus on reliability, extensibility, and developer experience.

- [x] Repository ZIP upload
- [x] Repository extraction and analysis
- [x] AI-powered repository assistant
- [x] Interactive architecture graph
- [ ] Advanced symbol and dependency analysis
- [ ] Source-level citations with file and line references
- [ ] GitHub repository integration
- [ ] GitHub issue-to-code navigation
- [ ] Contribution opportunity discovery
- [ ] Automated documentation generation
- [ ] Python SDK
- [ ] Command-line interface
- [ ] GitHub Action integration

---

##  Privacy & Local-First Approach

RepoPilot aims to prioritize developer privacy.

Our intended principles include:

- Local AI inference through Ollama.
- No unnecessary external transmission of source code.
- Transparent repository analysis.
- Read-only repository access by default.
- No automatic code modifications or Git pushes by AI.

Actual privacy guarantees depend on the enabled integrations and deployment configuration. Review your local configuration before analyzing sensitive repositories.

---

##  Contributing

We believe open-source software becomes better when developers build together.

Contributions, suggestions, bug reports, and feature requests are welcome!

To contribute:

1. Fork this repository.
2. Create a feature branch.

```bash
git checkout -b feature/your-feature-name
```

3. Make your changes.
4. Test your implementation.
5. Commit your changes.

```bash
git commit -m "feat: add your feature"
```

6. Push your branch.

```bash
git push origin feature/your-feature-name
```

7. Open a Pull Request.

Please follow the project's contribution guidelines.

---

## Issues & Feature Requests

Found a bug or have an idea to improve RepoPilot?

Open an issue in the GitHub repository with:
- A clear description.
- Steps to reproduce (for bugs).
- Expected and actual behavior.
- Screenshots or logs when relevant.

---

##  Vision

We envision RepoPilot as more than a code explanation tool.

We want to build a developer intelligence ecosystem that helps people understand repositories, navigate unfamiliar technologies, onboard faster, and contribute meaningfully to open-source projects.

**Understand the codebase. Discover its architecture. Find your way to contribute.**

---

##  License

This project is intended to be released under the **MIT License**.

Add a `LICENSE` file containing the MIT License text before claiming the project is officially licensed under MIT.

---

##  Support the Project

If you find RepoPilot interesting or useful:

- Give the repository a ⭐ Star.
- Report bugs and suggest improvements.
- Contribute new features.
- Share it with other developers.

Let's make understanding codebases easier.

**Built with curiosity and a passion for open source.**

### RepoPilot — Understand. Navigate. Contribute. 
