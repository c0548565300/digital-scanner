from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import uuid
import aiofiles
import shutil
import os
import uvicorn
import logging # הוספנו את ספריית הלוגים

from database import supabase
from schemas import CaseCreateRequest, SurveyAnalysisResult
from agents import SingleImageAnalyzerWorkflow, UnderwriterWorkflow

# --- הגדרת מערכת הלוגים ---
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)
# --------------------------

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
        ,"http://localhost:5174",
        "http://127.0.0.1:5174"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

vision_agent = SingleImageAnalyzerWorkflow(timeout=300.0)
underwriter_agent = UnderwriterWorkflow(timeout=300.0)

@app.post("/create-case")
async def create_case_endpoint(request: CaseCreateRequest):
    logger.info("מתחיל יצירת תיק חדש...")
    try:
        new_case_id = str(uuid.uuid4())
        
        supabase.table("cases").insert({
            "id": new_case_id,
            "customer_payload": request.customer_payload,
            "status": "collecting_images"
        }).execute()
        
        payload = request.customer_payload
        prop_desc = payload.get("property_description", {})
        
        required_rooms = ["דלת כניסה", "סלון", "מטבח", "חדרי שינה"] 
        prop_type = prop_desc.get("property_type", "")
        if prop_type in ["בית פרטי", "דו משפחתי\\טורי"]:
            required_rooms.append("צילום הדירה מבחוץ")
            required_rooms.append("גינה")
            
        additions = prop_desc.get("property_additions", [])
        if "מחסן" in str(additions):
            required_rooms.append("מחסן")
        if "מרפסת" in str(additions):
            required_rooms.append("מרפסת")
        if "פרגולה" in str(additions):
            required_rooms.append("פרגולה")

        logger.info(f"תיק חדש נוצר בהצלחה: {new_case_id}")
        return {
            "status": "success", 
            "case_id": new_case_id,
            "required_rooms": required_rooms
        }
    
    except Exception as e:
        logger.error(f"שגיאה ביצירת תיק: {str(e)}")
        # מחזירים שגיאת שרת 500
        raise HTTPException(status_code=500, detail=f"שגיאה פנימית ביצירת התיק: {str(e)}")

@app.post("/analyze-image")
async def analyze_image_endpoint(
    case_id: str = Form(...),
    category: str = Form(...),
    image: UploadFile = File(...) 
):
    logger.info(f"התקבלה תמונה לניתוח. תיק: {case_id}, קטגוריה: {category}")
    
   
    case_response = supabase.table("cases").select("customer_payload").eq("id", case_id).execute()
    if not case_response.data:
        logger.warning(f"תיק {case_id} לא נמצא במערכת")
        # מחזירים שגיאת 404 (Not Found)
        raise HTTPException(status_code=404, detail="תיק לא נמצא במערכת")
    
    survey_data_from_db = str(case_response.data[0]["customer_payload"])

    temp_file_path = f"temp_{uuid.uuid4()}_{image.filename}"
    safe_filename = f"{uuid.uuid4()}.jpg"
    storage_path = f"{case_id}/{safe_filename}"    
    
    async with aiofiles.open(temp_file_path, 'wb') as out_file:
        content = await image.read()
        await out_file.write(content)
        
    # === הוספי את שתי השורות האלו לבדיקה ===
    file_size = os.path.getsize(temp_file_path)
    logger.info(f"💾 שמרתי קובץ זמני. גודל הקובץ: {file_size} בתים. נתיב: {temp_file_path}")
    # =====================================    
    try:
        logger.info("מפעיל את סוכן ה-AI לניתוח התמונה...")
        result_event = await vision_agent.run(
            image_path=temp_file_path,
            category=category,
            survey_data=survey_data_from_db 
        )
        analysis_data = result_event.analysis_result
        
        logger.info("מעלה את התמונה ל-Supabase Storage...")
        with open(temp_file_path, "rb") as f:
            supabase.storage.from_("property-images").upload(
                path=storage_path,
                file=f,
                file_options={"content-type": image.content_type}
            )
        
        public_url_response = supabase.storage.from_("property-images").get_public_url(storage_path)
        image_url = public_url_response
        
        logger.info("שומר את תוצאות הניתוח במסד הנתונים...")
        supabase.table("image_analyses").insert({
            "case_id": case_id,
            "category": category,
            "image_url": image_url,
            "ai_analysis_result": analysis_data.model_dump()
        }).execute()
        
        logger.info(f"תהליך האנליזה הסתיים בהצלחה עבור {category} בתיק {case_id}")
        return {
            "status": "success", 
            "message": "התמונה נותחה, הועלתה לסטורג' ונשמרה ב-DB",
            "image_url": image_url
        }
        
    except HTTPException:
        raise # אם זו שגיאה יזומה שלנו, תעביר אותה הלאה
    except Exception as e:
        logger.error(f"שגיאה בלתי צפויה בניתוח תמונה (תיק {case_id}): {str(e)}")
        raise HTTPException(status_code=500, detail=f"שגיאה בניתוח התמונה: {str(e)}")
    finally:
        if os.path.exists(temp_file_path):
            os.remove(temp_file_path)
            logger.info("קובץ תמונה זמני נמחק מהשרת.")

@app.post("/finalize-case")
async def finalize_case_endpoint(case_id: str = Form(description="המזהה של התיק שאנחנו רוצים לסכם")):
    logger.info(f"מתחיל תהליך חיתום מסכם לתיק: {case_id}")
    try:
        case_response = supabase.table("cases").select("customer_payload").eq("id", case_id).execute()
        if not case_response.data:
            logger.warning(f"תיק {case_id} לא נמצא במערכת")
            raise HTTPException(status_code=404, detail="התיק לא נמצא במערכת")
            
        customer_payload = case_response.data[0]["customer_payload"]
        
        images_response = supabase.table("image_analyses").select("category, ai_analysis_result").eq("case_id", case_id).execute()
        all_images_data = images_response.data
        
        if not all_images_data:
             logger.warning(f"אי אפשר לסכם: לא נמצאו תמונות לתיק {case_id}")
             # שגיאת 400 - בקשה לא חוקית (חסר מידע)
             raise HTTPException(status_code=400, detail="לא נמצאו תמונות לתיק זה, לא ניתן לסכם")

        logger.info("מפעיל את סוכן החיתום...")
        decision = await underwriter_agent.run(
            customer_payload=str(customer_payload),
            all_images_data=all_images_data
        )
        
        logger.info("מעדכן את החלטת החיתום במסד הנתונים...")
        supabase.table("cases").update({
            "final_risk_level": decision.final_risk_level,
            "has_coverage_gap": decision.has_coverage_gap,
            "underwriter_summary": decision.underwriter_summary,
            "status": "needs_human_review" 
        }).eq("id", case_id).execute()
        
        logger.info(f"תיק {case_id} סוכם בהצלחה וממתין לאישור אנושי.")
        return {
            "status": "success",
            "message": "התיק נבדק וסוכם בהצלחה",
            "decision": decision.model_dump() 
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"שגיאה בסיכום תיק {case_id}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"שגיאה בסיכום התיק: {str(e)}")

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)