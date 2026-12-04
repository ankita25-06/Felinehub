import os
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import pandas as pd
from google import genai
from google.genai import types

# Initialize Gemini client (reads GEMINI_API_KEY from the environment)
gemini_client = genai.Client() if os.getenv("GEMINI_API_KEY") else None

# Models are tried in order. Google limits the older 2.5 models to accounts that already used them,
# so the current models come first and 2.5 is only a last resort.
# Override on Render with e.g. GEMINI_MODELS="gemini-3.8-flash,gemini-3.5-flash-lite"
DEFAULT_MODELS = "gemini-3.8-flash,gemini-3.5-flash-lite,gemini-2.5-flash"
MODELS = [m.strip() for m in os.getenv("GEMINI_MODELS", DEFAULT_MODELS).split(",") if m.strip()]

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Load breed information for the Breed Explorer
try:
    breeds_df = pd.read_csv("cat_breeds_summary.csv")
except Exception as e:
    print(f"Error loading breeds dataset: {e}")
    breeds_df = pd.DataFrame()

BREED_IMAGES = {
    "persian": "https://images.unsplash.com/photo-1518791841217-8f162f1e1131?w=600&auto=format&fit=crop",
    "siamese": "https://images.unsplash.com/photo-1513360309081-38f0762daed1?w=600&auto=format&fit=crop",
    "maine coon": "https://images.unsplash.com/photo-1533738363-b7f9aef128ce?w=600&auto=format&fit=crop",
    "bengal": "https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=600&auto=format&fit=crop",
    "ragdoll": "https://images.unsplash.com/photo-1573865526739-10659fec78a5?w=600&auto=format&fit=crop",
    "sphynx": "https://images.unsplash.com/photo-1526336024174-e58f5cdd8e13?w=600&auto=format&fit=crop",
    "british shorthair": "https://images.unsplash.com/photo-1574158622682-e40e69881006?w=600&auto=format&fit=crop",
    "abyssinian": "https://images.unsplash.com/photo-1513245543132-31f507417b26?w=600&auto=format&fit=crop",
    "scottish fold": "https://images.unsplash.com/photo-1561948955-570b270e7c36?w=600&auto=format&fit=crop",
    "russian blue": "https://images.unsplash.com/photo-1548767797-d8c844163c4c?w=600&auto=format&fit=crop",
    "birman": "https://images.unsplash.com/photo-1583795128727-6ec3642408f8?w=600&auto=format&fit=crop",
}
DEFAULT_CAT_IMAGE = "https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=600&auto=format&fit=crop"

HEALTH_SYSTEM_PROMPT = (
    "You are an expert feline veterinary triage assistant. Analyze ONLY the symptoms the owner "
    "describes and give an answer specific to them. Never give a generic answer. "
    "Never recommend human medications or specific drug doses (many are toxic to cats). "
    "Use exactly these sections:\n"
    "🚦 **Urgency:** one of Low / Medium / High / Emergency, with a one-line reason\n\n"
    "🐾 **Likely Conditions:** 2-3 possibilities, most likely first\n\n"
    "🔍 **Symptom Insights:** why these symptoms matter\n\n"
    "🌿 **Supportive Home Care:** safe, practical steps\n\n"
    "🚨 **When to See a Vet:** specific warning signs\n\n"
    "End with one line saying this is not a diagnosis."
)


class SymptomInput(BaseModel):
    description: str


class BreedChatInput(BaseModel):
    query: str


def call_gemini(contents, system_instruction=None, temperature=0.5):
    """Try each model in order. Raises HTTP 503 instead of returning a fake answer."""
    if not gemini_client:
        raise HTTPException(status_code=503, detail="AI service is not configured (GEMINI_API_KEY missing).")

    for model_id in MODELS:
        try:
            response = gemini_client.models.generate_content(
                model=model_id,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    temperature=temperature,
                ),
            )
            if response.text:
                return response.text.strip(), model_id
            print(f"Gemini model {model_id} returned an empty response")
        except Exception as err:
            # Full error goes to the Render logs so the real cause is visible
            print(f"Gemini model {model_id} error: {err}")

    raise HTTPException(status_code=503, detail="The AI service is temporarily unavailable. Please try again.")


def find_breed_context(query: str):
    """Return (breed_name_or_None, text context from the CSV)."""
    if breeds_df.empty:
        return None, ""
    name_col = next((c for c in breeds_df.columns if "breed" in c.lower()), breeds_df.columns[0])
    q = query.lower()
    mask = breeds_df[name_col].astype(str).str.lower().apply(lambda b: b in q)
    matched = breeds_df[mask]
    if matched.empty:
        return None, "Known breeds: " + ", ".join(breeds_df[name_col].astype(str).head(60))
    breed_name = str(matched.iloc[0][name_col])
    return breed_name, matched.head(3).to_csv(index=False)


@app.get("/")
def home():
    return {"message": "Welcome to the Cat Health and Breed API"}


@app.get("/api/ai-status")
def ai_status():
    """Debug helper: open /api/ai-status in your browser to see exactly why the AI is failing.
    Delete this route once everything works."""
    report = {"api_key_set": bool(os.getenv("GEMINI_API_KEY")), "models": {}}
    if not gemini_client:
        return report
    for model_id in MODELS:
        try:
            r = gemini_client.models.generate_content(model=model_id, contents="Reply with the single word: ok")
            report["models"][model_id] = f"OK: {(r.text or '').strip()[:40]}"
        except Exception as err:
            report["models"][model_id] = f"ERROR: {str(err)[:300]}"
    return report


@app.get("/api/breeds")
def get_all_breeds():
    return breeds_df.to_dict(orient="records")


@app.post("/api/diagnose")
def diagnose_cat(symptoms: SymptomInput):
    user_text = symptoms.description.strip()[:1500]
    if not user_text:
        raise HTTPException(status_code=400, detail="Please describe your cat's symptoms.")

    prompt = f"Cat owner's description of the symptoms:\n\"\"\"{user_text}\"\"\"\nGive the triage response."
    text, model_id = call_gemini(prompt, system_instruction=HEALTH_SYSTEM_PROMPT, temperature=0.4)
    return {"prediction": text, "confidence": f"AI Health Insight ({model_id})"}


@app.post("/api/breed-chat")
def breed_chat(payload: BreedChatInput):
    query = payload.query.strip()[:800]
    if not query:
        raise HTTPException(status_code=400, detail="Please ask a question about a cat breed.")

    breed, context = find_breed_context(query)
    prompt = (
        f"Dataset information:\n{context}\n\nQuestion: {query}\n\n"
        "Answer helpfully and concisely. Use the dataset where relevant."
    )
    text, _ = call_gemini(
        prompt,
        system_instruction="You are a friendly cat breed expert. Keep answers accurate and under 200 words.",
        temperature=0.6,
    )
    image = BREED_IMAGES.get((breed or "").lower(), DEFAULT_CAT_IMAGE)
    return {"answer": text, "detected_breed": breed, "image_url": image}


@app.post("/api/identify-breed-image")
async def identify_breed_image(file: UploadFile = File(...)):
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Please upload a valid image file.")

    parts = [
        types.Part.from_bytes(data=contents, mime_type=file.content_type or "image/jpeg"),
        (
            "Analyze this image of a cat and answer in this format:\n"
            "🐾 **Predicted Breed:** [breed or mix]\n\n"
            "🔍 **Key Physical Features:** [coat, pattern, eye color, face shape visible in this image]\n\n"
            "🌿 **Care Insight:** [grooming and health advice for this breed type]"
        ),
    ]
    text, _ = await run_in_threadpool(call_gemini, parts, None, 0.4)
    return {"analysis": text}