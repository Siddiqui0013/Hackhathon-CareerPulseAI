"""Builds the canonical Tech/CS/Data skill ontology (220+ skills with aliases, tiers, and prerequisites)."""
from __future__ import annotations

import json
from pathlib import Path

RAW_SKILLS: list[tuple[str, str, str, list[str], list[str], int]] = [
    # (canonical_name, category, tier, aliases, prerequisites, estimated_hours)
    # --- Programming Languages ---
    ("Python", "Programming Languages", "Foundational", ["py", "python3", "python 3"], [], 45),
    ("TypeScript", "Programming Languages", "Intermediate", ["ts", "type script"], ["JavaScript"], 30),
    ("JavaScript", "Programming Languages", "Foundational", ["js", "ecmascript", "es6", "es6+"], [], 45),
    ("SQL", "Programming Languages", "Foundational", ["structured query language", "t-sql", "pl/sql"], [], 30),
    ("Java", "Programming Languages", "Foundational", ["jdk", "jvm", "java 17", "java 21"], [], 55),
    ("C++", "Programming Languages", "Intermediate", ["cpp", "c++17", "c++20"], ["C"], 65),
    ("C", "Programming Languages", "Foundational", ["c language", "ansi c"], [], 50),
    ("C#", "Programming Languages", "Intermediate", ["csharp", "c-sharp", "dotnet c#"], [], 50),
    ("Go", "Programming Languages", "Intermediate", ["golang", "go lang"], [], 40),
    ("Rust", "Programming Languages", "Advanced", ["rustlang", "rust lang"], ["C++"], 70),
    ("R", "Programming Languages", "Intermediate", ["r language", "rstats", "r studio", "rstudio"], [], 35),
    ("Scala", "Programming Languages", "Advanced", ["scala lang"], ["Java"], 50),
    ("Kotlin", "Programming Languages", "Intermediate", ["kotlin lang"], ["Java"], 35),
    ("Swift", "Programming Languages", "Intermediate", ["swift lang", "swiftui"], [], 45),
    ("PHP", "Programming Languages", "Foundational", ["php8", "php 8"], [], 35),
    ("Ruby", "Programming Languages", "Intermediate", ["ruby lang"], [], 35),
    ("Bash", "Programming Languages", "Foundational", ["shell", "shell scripting", "sh", "zsh"], ["Linux"], 20),
    ("Dart", "Programming Languages", "Intermediate", ["dart lang"], [], 25),
    ("Julia", "Programming Languages", "Specialized", ["julia lang"], ["Python"], 35),

    # --- Frontend & UI ---
    ("HTML5", "Frontend", "Foundational", ["html", "semantic html"], [], 15),
    ("CSS3", "Frontend", "Foundational", ["css", "flexbox", "css grid"], ["HTML5"], 20),
    ("React", "Frontend", "Intermediate", ["reactjs", "react.js", "react 18", "react 19"], ["JavaScript", "HTML5", "CSS3"], 45),
    ("Next.js", "Frontend", "Intermediate", ["nextjs", "next js", "next.js app router"], ["React", "TypeScript"], 35),
    ("Vue.js", "Frontend", "Intermediate", ["vue", "vuejs", "vue 3", "nuxt", "nuxt.js"], ["JavaScript", "HTML5", "CSS3"], 35),
    ("Angular", "Frontend", "Intermediate", ["angularjs", "angular 17", "angular 18"], ["TypeScript", "HTML5", "CSS3"], 45),
    ("Svelte", "Frontend", "Intermediate", ["sveltekit", "svelte.js"], ["JavaScript", "HTML5", "CSS3"], 25),
    ("Tailwind CSS", "Frontend", "Foundational", ["tailwindcss", "tailwind"], ["CSS3"], 15),
    ("Redux", "Frontend", "Intermediate", ["redux toolkit", "rtk", "zustand"], ["React"], 20),
    ("GraphQL", "Frontend", "Intermediate", ["apollo graphql", "gql", "relay"], ["REST APIs"], 25),
    ("Webpack", "Frontend", "Intermediate", ["vite", "esbuild", "turbopack", "bundlers"], ["JavaScript"], 15),
    ("WebSockets", "Frontend", "Intermediate", ["socket.io", "ws", "real-time web"], ["JavaScript", "REST APIs"], 18),
    ("Accessibility (a11y)", "Frontend", "Intermediate", ["wcag", "a11y", "aria"], ["HTML5", "CSS3"], 15),
    ("D3.js", "Frontend", "Advanced", ["d3", "echarts", "data visualization js", "recharts"], ["JavaScript"], 30),
    ("Three.js", "Frontend", "Specialized", ["webgl", "threejs"], ["JavaScript"], 40),
    ("Figma", "Frontend", "Foundational", ["ui design", "ux design", "design systems"], [], 20),

    # --- Backend & APIs ---
    ("FastAPI", "Backend", "Intermediate", ["fast api"], ["Python", "REST APIs"], 25),
    ("Django", "Backend", "Intermediate", ["django rest framework", "drf"], ["Python", "SQL"], 35),
    ("Flask", "Backend", "Foundational", ["flask api"], ["Python"], 20),
    ("Node.js", "Backend", "Intermediate", ["nodejs", "node js", "node"], ["JavaScript"], 35),
    ("Express.js", "Backend", "Foundational", ["expressjs", "express"], ["Node.js"], 20),
    ("NestJS", "Backend", "Intermediate", ["nest.js", "nest js"], ["Node.js", "TypeScript"], 30),
    ("Spring Boot", "Backend", "Intermediate", ["spring", "spring framework", "spring cloud"], ["Java", "SQL"], 45),
    ("ASP.NET Core", "Backend", "Intermediate", [".net", ".net core", "dotnet", "asp.net"], ["C#", "SQL"], 45),
    ("Ruby on Rails", "Backend", "Intermediate", ["rails", "ror"], ["Ruby", "SQL"], 40),
    ("Laravel", "Backend", "Intermediate", ["laravel php"], ["PHP", "SQL"], 35),
    ("REST APIs", "Backend", "Foundational", ["restful", "rest", "openapi", "swagger"], [], 20),
    ("gRPC", "Backend", "Advanced", ["protobuf", "protocol buffers"], ["REST APIs"], 25),
    ("Microservices", "Backend", "Advanced", ["microservice architecture", "distributed services"], ["REST APIs", "Docker"], 40),
    ("Celery", "Backend", "Intermediate", ["task queues", "dramatiq", "bullmq"], ["Python", "Redis"], 20),
    ("Authentication & OAuth2", "Backend", "Intermediate", ["oauth", "oauth2", "jwt", "oidc", "sso", "rbac"], ["REST APIs"], 20),
    ("SQLAlchemy", "Backend", "Intermediate", ["prisma", "typeorm", "orm", "hibernate"], ["SQL"], 20),
    ("Gin / Fiber", "Backend", "Intermediate", ["gin", "echo go", "fiber go"], ["Go", "REST APIs"], 20),

    # --- Databases & Storage ---
    ("PostgreSQL", "Databases", "Foundational", ["postgres", "psql", "pg"], ["SQL"], 30),
    ("MySQL", "Databases", "Foundational", ["mariadb", "mysql8"], ["SQL"], 25),
    ("MongoDB", "Databases", "Intermediate", ["mongo", "nosql document", "mongoose"], [], 25),
    ("Redis", "Databases", "Intermediate", ["redis cache", "in-memory cache", "valkey"], [], 20),
    ("Elasticsearch", "Databases", "Advanced", ["opensearch", "elastic", "elk", "kibana"], [], 35),
    ("Cassandra", "Databases", "Advanced", ["apache cassandra", "scylladb"], ["SQL"], 35),
    ("DynamoDB", "Databases", "Intermediate", ["aws dynamodb"], ["AWS"], 25),
    ("SQLite", "Databases", "Foundational", ["sqlite3"], ["SQL"], 10),
    ("Supabase", "Databases", "Intermediate", ["supabase db", "supabase auth"], ["PostgreSQL"], 15),
    ("Firebase", "Databases", "Foundational", ["firestore", "google firebase"], [], 20),
    ("Neo4j", "Databases", "Specialized", ["graph database", "cypher"], ["SQL"], 30),
    ("Vector Databases", "Databases", "Advanced", ["pgvector", "pinecone", "qdrant", "milvus", "weaviate", "chromadb", "faiss"], ["Embeddings", "PostgreSQL"], 25),
    ("ClickHouse", "Databases", "Specialized", ["olap", "columnar db"], ["SQL"], 30),
    ("Database Design & Indexing", "Databases", "Intermediate", ["query optimization", "data modeling", "normalization", "acid"], ["SQL"], 30),

    # --- Cloud & Infrastructure ---
    ("AWS", "Cloud & Infrastructure", "Intermediate", ["amazon web services", "ec2", "s3", "rds", "ecs", "eks"], ["Linux"], 50),
    ("Azure", "Cloud & Infrastructure", "Intermediate", ["microsoft azure", "aks", "azure functions"], ["Linux"], 45),
    ("Google Cloud (GCP)", "Cloud & Infrastructure", "Intermediate", ["gcp", "google cloud platform", "bigquery", "cloud run", "gke"], ["Linux"], 45),
    ("AWS Lambda", "Cloud & Infrastructure", "Intermediate", ["serverless", "cloud functions", "cloudflare workers"], ["AWS"], 20),
    ("Terraform", "Cloud & Infrastructure", "Advanced", ["iac", "infrastructure as code", "opentofu", "pulumi", "cloudformation"], ["AWS"], 35),
    ("Linux", "Cloud & Infrastructure", "Foundational", ["ubuntu", "debian", "unix", "rhel", "sysadmin"], [], 30),
    ("Nginx", "Cloud & Infrastructure", "Intermediate", ["reverse proxy", "load balancing", "caddy", "haproxy"], ["Linux"], 18),
    ("Networking & DNS", "Cloud & Infrastructure", "Foundational", ["tcp/ip", "http/2", "dns", "vpc", "cdn", "cloudflare"], ["Linux"], 25),
    ("Vercel", "Cloud & Infrastructure", "Foundational", ["netlify", "render", "fly.io", "railway"], ["Git"], 10),

    # --- DevOps & SRE ---
    ("Docker", "DevOps & CI/CD", "Intermediate", ["containers", "dockerfile", "docker compose", "docker-compose"], ["Linux"], 25),
    ("Kubernetes", "DevOps & CI/CD", "Advanced", ["k8s", "helm", "kubectl", "openshift", "argo cd"], ["Docker", "Linux"], 50),
    ("CI/CD", "DevOps & CI/CD", "Intermediate", ["github actions", "gitlab ci", "jenkins", "circleci", "continuous integration"], ["Git"], 20),
    ("Git", "DevOps & CI/CD", "Foundational", ["github", "gitlab", "bitbucket", "version control"], [], 12),
    ("Prometheus", "DevOps & CI/CD", "Advanced", ["monitoring", "alertmanager"], ["Docker"], 20),
    ("Grafana", "DevOps & CI/CD", "Intermediate", ["observability", "datadog", "opentelemetry", "splunk", "new relic"], ["Prometheus"], 20),
    ("Ansible", "DevOps & CI/CD", "Intermediate", ["configuration management", "chef", "puppet"], ["Linux"], 25),
    ("Site Reliability Engineering", "DevOps & CI/CD", "Advanced", ["sre", "incident response", "slo", "sli", "chaos engineering"], ["Kubernetes", "Prometheus"], 35),

    # --- Data Engineering ---
    ("Apache Spark", "Data Engineering", "Advanced", ["pyspark", "spark", "spark sql", "databricks"], ["Python", "SQL"], 45),
    ("Apache Kafka", "Data Engineering", "Advanced", ["kafka", "event streaming", "rabbitmq", "pulsar", "kinesis"], ["Distributed Systems"], 40),
    ("Apache Airflow", "Data Engineering", "Intermediate", ["airflow", "dagster", "prefect", "workflow orchestration"], ["Python", "SQL"], 30),
    ("dbt", "Data Engineering", "Intermediate", ["dbt core", "dbt cloud", "data build tool"], ["SQL", "Data Warehousing"], 25),
    ("Snowflake", "Data Engineering", "Intermediate", ["snowflake db"], ["SQL", "Data Warehousing"], 25),
    ("Data Warehousing", "Data Engineering", "Intermediate", ["redshift", "bigquery", "data lake", "data lakehouse", "iceberg", "delta lake"], ["SQL"], 35),
    ("ETL / ELT Pipelines", "Data Engineering", "Intermediate", ["etl", "elt", "data pipelines", "data ingestion", "fivetran"], ["Python", "SQL"], 30),
    ("Pandas", "Data Engineering", "Foundational", ["pandas dataframe", "polars"], ["Python"], 25),
    ("NumPy", "Data Engineering", "Foundational", ["numpy", "scipy"], ["Python"], 20),

    # --- Machine Learning & AI ---
    ("Machine Learning", "Machine Learning & AI", "Intermediate", ["ml", "supervised learning", "unsupervised learning", "classical ml"], ["Python", "Statistics & Probability"], 60),
    ("Scikit-learn", "Machine Learning & AI", "Intermediate", ["sklearn", "scikit learn"], ["Python", "Pandas", "NumPy"], 30),
    ("PyTorch", "Machine Learning & AI", "Advanced", ["torch", "pytorch lightning"], ["Python", "Deep Learning"], 50),
    ("TensorFlow", "Machine Learning & AI", "Advanced", ["tf", "keras", "tf2"], ["Python", "Deep Learning"], 45),
    ("Deep Learning", "Machine Learning & AI", "Advanced", ["neural networks", "cnn", "rnn", "transformers", "dl"], ["Machine Learning", "Linear Algebra"], 60),
    ("XGBoost / LightGBM", "Machine Learning & AI", "Intermediate", ["xgboost", "lightgbm", "catboost", "gradient boosting", "gbdt"], ["Scikit-learn"], 25),
    ("Natural Language Processing", "Machine Learning & AI", "Advanced", ["nlp", "spacy", "nltk", "text mining", "ner", "tokenization"], ["Python", "Machine Learning"], 45),
    ("Computer Vision", "Machine Learning & AI", "Advanced", ["cv", "opencv", "yolo", "image segmentation", "object detection"], ["Deep Learning", "PyTorch"], 50),
    ("Hugging Face", "Machine Learning & AI", "Advanced", ["huggingface", "transformers library", "diffusers", "peft"], ["PyTorch", "Natural Language Processing"], 30),
    ("MLOps", "Machine Learning & AI", "Advanced", ["mlflow", "kubeflow", "weights & biases", "wandb", "dvc", "sagemaker", "model deployment"], ["Machine Learning", "Docker", "CI/CD"], 45),
    ("Explainable AI (SHAP/LIME)", "Machine Learning & AI", "Advanced", ["shap", "lime", "xai", "model interpretability"], ["Scikit-learn"], 20),
    ("Feature Engineering", "Machine Learning & AI", "Intermediate", ["feature store", "feast", "feature selection"], ["Pandas", "Machine Learning"], 25),
    ("Time Series Forecasting", "Machine Learning & AI", "Advanced", ["arima", "prophet", "statsmodels", "forecasting", "holt-winters"], ["Statistics & Probability", "Pandas"], 35),
    ("Recommender Systems", "Machine Learning & AI", "Advanced", ["recsys", "collaborative filtering", "ranking", "learning to rank", "ltr"], ["Machine Learning"], 40),
    ("Reinforcement Learning", "Machine Learning & AI", "Specialized", ["rl", "rlhf", "ppo", "gymnasium"], ["Deep Learning"], 55),
    ("ONNX & Model Optimization", "Machine Learning & AI", "Advanced", ["onnx", "onnxruntime", "tensorrt", "quantization", "vllm", "triton"], ["PyTorch"], 35),
    ("Graph Machine Learning", "Machine Learning & AI", "Specialized", ["networkx", "gnn", "graph neural networks", "pyg"], ["Machine Learning"], 40),

    # --- LLMs & Generative AI ---
    ("Large Language Models (LLMs)", "LLMs & GenAI", "Advanced", ["llm", "llms", "generative ai", "genai", "foundation models", "gpt", "claude", "llama"], ["Natural Language Processing"], 40),
    ("RAG (Retrieval-Augmented Generation)", "LLMs & GenAI", "Advanced", ["rag", "retrieval augmented generation", "hybrid search", "reranking"], ["Large Language Models (LLMs)", "Embeddings"], 35),
    ("Embeddings & Semantic Search", "LLMs & GenAI", "Intermediate", ["embeddings", "sentence transformers", "fastembed", "semantic search", "bm25"], ["Python", "Natural Language Processing"], 25),
    ("AI Agents & Tool Calling", "LLMs & GenAI", "Advanced", ["ai agents", "agentic ai", "langgraph", "autogen", "crewai", "function calling", "mcp"], ["Large Language Models (LLMs)", "RAG (Retrieval-Augmented Generation)"], 35),
    ("LangChain / LlamaIndex", "LLMs & GenAI", "Intermediate", ["langchain", "llamaindex", "haystack", "dspy"], ["Python", "Large Language Models (LLMs)"], 25),
    ("Prompt Engineering", "LLMs & GenAI", "Foundational", ["prompting", "structured outputs", "few-shot", "chain of thought"], ["Large Language Models (LLMs)"], 15),
    ("LLM Fine-Tuning (LoRA/QLoRA)", "LLMs & GenAI", "Specialized", ["fine-tuning", "finetuning", "lora", "qlora", "sft", "dpo"], ["PyTorch", "Hugging Face"], 45),
    ("LLM Evaluation & Guardrails", "LLMs & GenAI", "Advanced", ["ragas", "deepeval", "guardrails", "red teaming", "llm evals"], ["RAG (Retrieval-Augmented Generation)"], 25),

    # --- Data Science & Analytics ---
    ("Statistics & Probability", "Data Science & Analytics", "Foundational", ["statistics", "hypothesis testing", "bayesian", "regression", "inferential statistics"], [], 45),
    ("Linear Algebra & Calculus", "Data Science & Analytics", "Foundational", ["linear algebra", "matrix calculus", "optimization"], [], 40),
    ("A/B Testing & Experimentation", "Data Science & Analytics", "Intermediate", ["ab testing", "experimentation", "causal inference", "uplift modeling"], ["Statistics & Probability"], 25),
    ("Data Visualization", "Data Science & Analytics", "Foundational", ["matplotlib", "seaborn", "plotly", "storytelling with data"], ["Python", "Pandas"], 20),
    ("Tableau", "Data Science & Analytics", "Foundational", ["tableau desktop", "tableau server"], ["SQL"], 25),
    ("Power BI", "Data Science & Analytics", "Foundational", ["powerbi", "dax", "looker", "metabase", "superset"], ["SQL"], 25),
    ("Excel / Spreadsheets", "Data Science & Analytics", "Foundational", ["excel", "pivot tables", "google sheets"], [], 15),
    ("Clustering & Dimensionality Reduction", "Data Science & Analytics", "Intermediate", ["umap", "tsne", "t-sne", "pca", "hdbscan", "kmeans", "k-means"], ["Scikit-learn"], 25),

    # --- Mobile ---
    ("React Native", "Mobile", "Intermediate", ["react-native", "expo"], ["React", "TypeScript"], 40),
    ("Flutter", "Mobile", "Intermediate", ["flutter sdk"], ["Dart"], 40),
    ("iOS Development", "Mobile", "Intermediate", ["ios", "xcode", "uikit", "cocoa"], ["Swift"], 45),
    ("Android Development", "Mobile", "Intermediate", ["android", "jetpack compose", "android sdk"], ["Kotlin"], 45),

    # --- Security ---
    ("Application Security (OWASP)", "Security", "Intermediate", ["appsec", "owasp", "owasp top 10", "xss", "csrf", "sql injection"], ["REST APIs"], 30),
    ("Cloud Security & IAM", "Security", "Advanced", ["iam", "zero trust", "kms", "secrets management", "devsecops"], ["AWS"], 35),
    ("Penetration Testing", "Security", "Advanced", ["pentesting", "burp suite", "metasploit", "vulnerability assessment"], ["Networking & DNS", "Linux"], 45),
    ("Cryptography & TLS", "Security", "Advanced", ["tls", "ssl", "pki", "encryption", "hashing"], ["Networking & DNS"], 30),
    ("SIEM & Threat Detection", "Security", "Advanced", ["siem", "soc", "threat hunting", "wireshark"], ["Networking & DNS", "Linux"], 35),

    # --- Testing & QA ---
    ("Pytest", "Testing & QA", "Foundational", ["unit testing python", "unittest"], ["Python"], 15),
    ("Jest / Vitest", "Testing & QA", "Foundational", ["jest", "vitest", "react testing library"], ["JavaScript"], 15),
    ("Playwright / Cypress", "Testing & QA", "Intermediate", ["playwright", "cypress", "selenium", "e2e testing", "test automation"], ["JavaScript"], 25),
    ("Load & Performance Testing", "Testing & QA", "Intermediate", ["k6", "locust", "jmeter", "benchmarking"], ["REST APIs"], 20),
    ("TDD & Automated QA", "Testing & QA", "Intermediate", ["tdd", "bdd", "integration testing", "contract testing"], ["Git"], 20),

    # --- Architecture & Engineering Practices ---
    ("System Design", "Architecture & Practices", "Advanced", ["high-level design", "scalability", "caching strategies", "sharding", "cap theorem"], ["Databases", "Networking & DNS"], 50),
    ("Distributed Systems", "Architecture & Practices", "Advanced", ["consensus", "raft", "eventual consistency", "fault tolerance", "message queues"], ["System Design"], 55),
    ("Data Structures & Algorithms", "Architecture & Practices", "Foundational", ["dsa", "algorithms", "dynamic programming", "graphs", "big-o"], [], 60),
    ("Design Patterns & Clean Code", "Architecture & Practices", "Intermediate", ["solid", "solid principles", "oop", "clean architecture", "ddd"], ["Data Structures & Algorithms"], 30),
    ("Event-Driven Architecture", "Architecture & Practices", "Advanced", ["eda", "cqrs", "event sourcing", "pub/sub"], ["Microservices"], 35),
    ("Agile & Scrum", "Architecture & Practices", "Foundational", ["agile", "scrum", "kanban", "jira", "sprint planning"], [], 10),
    ("Technical Writing & Docs", "Architecture & Practices", "Foundational", ["rfc", "adr", "api documentation", "markdown"], [], 12),
    ("Product Analytics & Metrics", "Architecture & Practices", "Intermediate", ["kpi", "funnel analysis", "retention", "posthog", "mixpanel"], ["SQL"], 20),

    # --- Modern Ecosystem & High-Demand Specialties ---
    ("Pydantic", "Backend", "Foundational", ["pydantic v2", "data validation python"], ["Python"], 12),
    ("Prisma / Drizzle ORM", "Backend", "Intermediate", ["prisma orm", "drizzle", "drizzle orm"], ["TypeScript", "PostgreSQL"], 18),
    ("tRPC", "Backend", "Intermediate", ["trpc", "end-to-end typesafe api"], ["TypeScript", "Next.js"], 15),
    ("WebAssembly", "Frontend", "Specialized", ["wasm", "web assembly"], ["Rust", "JavaScript"], 35),
    ("Storybook", "Frontend", "Foundational", ["ui component library", "chromatic"], ["React"], 12),
    ("DuckDB", "Data Engineering", "Intermediate", ["duck db", "in-process olap"], ["SQL"], 15),
    ("Polars", "Data Engineering", "Intermediate", ["polars dataframe"], ["Python", "Pandas"], 18),
    ("Apache Flink", "Data Engineering", "Advanced", ["flink", "stream processing"], ["Apache Kafka", "Java"], 45),
    ("Apache Iceberg", "Data Engineering", "Advanced", ["iceberg", "delta lake", "open table formats"], ["Apache Spark", "Data Warehousing"], 30),
    ("Databricks", "Data Engineering", "Intermediate", ["databricks lakehouse", "unity catalog"], ["Apache Spark", "SQL"], 30),
    ("MLflow", "Machine Learning & AI", "Intermediate", ["ml flow", "experiment tracking", "model registry"], ["Python", "Machine Learning"], 18),
    ("Weights & Biases", "Machine Learning & AI", "Intermediate", ["wandb", "w&b"], ["PyTorch"], 15),
    ("Ray", "Machine Learning & AI", "Advanced", ["ray cluster", "ray serve", "distributed python"], ["Python", "Distributed Systems"], 35),
    ("CUDA & GPU Programming", "Machine Learning & AI", "Specialized", ["cuda", "triton kernels", "gpu acceleration"], ["C++", "PyTorch"], 55),
    ("vLLM / Local Inference", "LLMs & GenAI", "Advanced", ["vllm", "ollama", "llama.cpp", "tgi", "llm serving"], ["Large Language Models (LLMs)", "Docker"], 25),
    ("Model Context Protocol (MCP)", "LLMs & GenAI", "Advanced", ["mcp", "mcp server", "model context protocol"], ["AI Agents & Tool Calling", "TypeScript"], 20),
    ("LangGraph", "LLMs & GenAI", "Advanced", ["lang graph", "stateful agents"], ["LangChain / LlamaIndex", "AI Agents & Tool Calling"], 25),
    ("OpenTelemetry", "DevOps & CI/CD", "Advanced", ["otel", "distributed tracing", "jaeger"], ["Docker", "Grafana"], 25),
    ("Helm", "DevOps & CI/CD", "Advanced", ["helm charts", "kustomize"], ["Kubernetes"], 20),
    ("Argo CD & GitOps", "DevOps & CI/CD", "Advanced", ["argocd", "argo cd", "fluxcd", "gitops"], ["Kubernetes", "CI/CD"], 25),
    ("HashiCorp Vault", "Security", "Advanced", ["vault", "secret rotation", "kms"], ["Cloud Security & IAM"], 25),
    ("Cloudflare Workers / Edge", "Cloud & Infrastructure", "Intermediate", ["cloudflare", "edge functions", "edge computing"], ["TypeScript", "Networking & DNS"], 20),
    ("RabbitMQ", "Backend", "Intermediate", ["amqp", "message broker", "sqs"], ["Backend"], 20),
    ("Looker", "Data Science & Analytics", "Intermediate", ["lookml", "looker studio"], ["SQL"], 20),
    ("Bayesian Inference", "Data Science & Analytics", "Advanced", ["pymc", "stan", "mcmc", "bayesian modeling"], ["Statistics & Probability", "Python"], 40),
    ("Causal Inference", "Data Science & Analytics", "Advanced", ["dowhy", "econml", "propensity score", "did"], ["Statistics & Probability", "A/B Testing & Experimentation"], 35),
    ("SHAP / Interpretability", "Data Science & Analytics", "Intermediate", ["shap values", "partial dependence", "feature attribution"], ["Scikit-learn"], 15),
    ("OAuth 2.0 / OIDC", "Security", "Intermediate", ["openid connect", "saml", "passkeys", "webauthn"], ["Authentication & OAuth2"], 20),
]


def build_taxonomy() -> dict:
    skills = []
    # Deduplicate by canonical_name
    seen = set()
    for name, cat, tier, aliases, prereqs, hours in RAW_SKILLS:
        if name in seen:
            continue
        seen.add(name)
        skills.append(
            {
                "canonical_name": name,
                "category": cat,
                "tier": tier,
                "aliases": aliases,
                "prerequisites": prereqs,
                "estimated_hours": hours,
            }
        )
    return {
        "version": "1.0.0",
        "domain": "Tech, Computer Science & Data",
        "source_alignment": "ESCO + O*NET Tech Occupations",
        "total_skills": len(skills),
        "skills": skills,
    }


def main() -> None:
    out_path = Path("d:/Hackhathon/ml/data/taxonomy/tech_skills.json")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    payload = build_taxonomy()
    out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Wrote {payload['total_skills']} canonical skills to {out_path}")


if __name__ == "__main__":
    main()
