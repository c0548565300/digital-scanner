import os
import json
from PIL import Image
from pydantic import ValidationError

from llama_index.core import Settings, PromptTemplate
from llama_index.core.workflow import Workflow, StartEvent, StopEvent, step

# ה-SDK הרשמי של ג'מיני לעבודה עם תמונות!
from google import genai
from google.genai import types

# ה-LLM הישן של LlamaIndex - נשאיר אותו רק בשביל החתם (שקורא טקסט)
from llama_index.llms.google_genai import GoogleGenAI

from schemas import SurveyAnalysisResult, UnderwritingDecision, ImageAnalyzedEvent
from prompts import INSTRUCTIONS_MAP, get_vision_prompt, get_underwriter_prompt
from dotenv import load_dotenv

load_dotenv()

# אתחול הלקוח הרשמי של ג'מיני
gemini_client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

# אתחול הלקוח של LlamaIndex עבור החתם המסכם
llm_text = GoogleGenAI(
    model="gemini-2.5-flash",
    api_key=os.getenv("GEMINI_API_KEY"),
    max_tokens=4096
)  
Settings.llm = llm_text


class SingleImageAnalyzerWorkflow(Workflow):
    @step
    async def analyze_image_step(self, ev: StartEvent) -> StopEvent:
        image_path = ev.get("image_path")
        category = ev.get("category") 
        survey_data = ev.get("survey_data")
        
        default_instruction = "סרוק את התמונה לאיתור חריגות, רטיבות, מצב תחזוקה, או סממני יוקרה."
        category_instructions = INSTRUCTIONS_MAP.get(category, default_instruction)

        dynamic_prompt = get_vision_prompt(category, survey_data, category_instructions)
        
        try:
            # פותחים את התמונה הפיזית!
            img = Image.open(image_path)
            
            # שולחים את התמונה והטקסט ישירות לג'מיני
            response = gemini_client.models.generate_content(
                model='gemini-2.5-flash',
                contents=[img, dynamic_prompt],
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=SurveyAnalysisResult, # כופה עליו להחזיר JSON במבנה שלך
                    temperature=0.1 # טמפרטורה נמוכה שלא ימציא דברים
                ),
            )
            
            # ממירים את התשובה לאובייקט Pydantic
            parsed_result = SurveyAnalysisResult.model_validate_json(response.text)
            
            final_event = ImageAnalyzedEvent(image_category=category, analysis_result=parsed_result)
            return StopEvent(result=final_event)
            
        except Exception as e:
            print(f"Error in Vision Agent: {str(e)}")
            # במקרה של שגיאה, נחזיר אובייקט ריק כדי שהשרת לא יקרוס
            fallback_result = SurveyAnalysisResult(
                is_image_clear=False,
                traffic_light_status="red",
                visual_anchors=[],
                property_gaps=[],
                risk_alerts=[],
                summary=f"שגיאה בניתוח התמונה: {str(e)}"
            )
            final_event = ImageAnalyzedEvent(image_category=category, analysis_result=fallback_result)
            return StopEvent(result=final_event)
    

class UnderwriterWorkflow(Workflow):
    @step
    async def evaluate_case(self, ev: StartEvent) -> StopEvent:
        customer_payload = ev.get("customer_payload")
        all_images_data = ev.get("all_images_data") 
        
        formatted_report = ""
        if isinstance(all_images_data, list):
            for image_record in all_images_data: 
                category = image_record.get("category", "לא ידוע")
                raw_result = image_record.get("ai_analysis_result", {})
                try:
                    parsed_result = SurveyAnalysisResult(**raw_result)
                    gaps_texts = [f"{gap.item_name} ({gap.gap_description})" for gap in parsed_result.property_gaps]
                    alerts_texts = [f"[{alert.alert_level.upper()}] {alert.reason}" for alert in parsed_result.risk_alerts]
                    anchors_count = len(parsed_result.visual_anchors)
                    
                    formatted_report += f"\n📍 חדר: {category}\n"
                    formatted_report += f"   - פערים ותת-ביטוח: {', '.join(gaps_texts) if gaps_texts else 'אין'}\n"
                    formatted_report += f"   - התראות סיכון: {', '.join(alerts_texts) if alerts_texts else 'אין'}\n"
                    formatted_report += f"   - כמות עוגנים ויזואליים שנשמרו: {anchors_count}\n"
                except Exception as e:
                    formatted_report += f"\n📍 חדר: {category} (שגיאה בקריאת הנתונים מהמסד)\n"
        else:
            formatted_report = str(all_images_data)

        prompt_str = get_underwriter_prompt(customer_payload, formatted_report)
        prompt_template = PromptTemplate(prompt_str)
        
        # החתם עובד רק עם טקסט, אז LlamaIndex סבבה פה
        response = await llm_text.astructured_predict(UnderwritingDecision, prompt_template)
        
        return StopEvent(result=response)