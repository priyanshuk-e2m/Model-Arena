## 1. What I built (2-3 lines)
A full-stack application that takes a prompt for a specific agency task and provides an interface to the team for rating different models based on their speed, answer quality and cost.

## 2. Why this approach
I expanded the judge to LLM as a judge part for voting, for which I used a decisions model. But the LLM only accesses the quality rating, the speed an dcost rating is done using the if-ese ruling. I chose not to use LLM for that because it is an simpe task and can be handled by simple ruling and did not require burning of tokens.

## 3. Data model

```mermaid
erDiagram
    users ||--o{ votes : casts
    tasks ||--o{ runs : has
    tasks ||--o{ votes : receives
    runs ||--o{ responses : produces
    responses ||--o{ votes : receives

    users {
        int id PK
        string name
        string email UK
        string password_hash
        datetime created_at
    }
    tasks {
        int id PK
        string name
        text default_prompt
        float alpha
        float beta
        float gamma
        json models_config
        datetime created_at
    }
    runs {
        int id PK
        int task_id FK
        text prompt_used
        datetime created_at
    }
    responses {
        int id PK
        int run_id FK
        string model_id
        string blind_label
        text output_text
        string status
        int latency_ms
        int input_tokens
        int output_tokens
        float cost_usd
        datetime created_at
    }
    votes {
        int id PK
        int response_id FK
        int task_id FK
        int user_id FK
        bool is_llm_judge
        string judge_model
        int quality_score
        int speed_score
        int cost_score
        float combined_score
        datetime created_at
    }
```

---

## 4. Where AI is used and how
In this porject task creater adds all available models for a given task and they are called parallely in streaming response model since it explains the voter how fast a model is able to generate the answers. The regular code is generating the final score of the review using a formula to combine the score around 3 categories. The LLM output is rated by the user only or a user can choose to vote using the LLM.

## 5. How I handled messy input
I created a 30 s timeout window for the http client which will call the models and if the time exceeds, the message is displayed and user is given a chance to run that particular model again. Also all fields are made required and the validation of input is done using the pydantic library's BaseModel class.

## 6. Architecture and deployment
Frontend: Vercel
Backend: Railway
Database: Supabase

## 7. Cost and limits
Rough cost per use:  Right now for demo we are using the free models provided by OpenRouter, but if model is paid and task creater inserts the cost per million tokens, the cost is shown right on the bench tab for each model. And for LLM as judge, we are using free raven-1 model from langchain provided by OpenRouter.

## 8. What I skipped and what I'd add next
CRUD Operations for tasks are not added right now, since the major learning was the LLM evaluation part and the project level was beginner so I focused on that part better.

## 9. Demo steps and what happened in each
Register user
Login user
Create a task
Vote on that task: LLM call might fail, retry possible.
See the leaderboard for each task and individual votes.
