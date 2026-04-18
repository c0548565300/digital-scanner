import os
from llama_index.core import Settings, PromptTemplate
from llama_index.llms.openai import OpenAI
from llama_index.core.workflow import Workflow, StartEvent, StopEvent, step
from llama_index.core.schema import ImageDocument
from schemas import SurveyAnalysisResult, UnderwritingDecision, ImageAnalyzedEvent
from prompts import INSTRUCTIONS_MAP, get_vision_prompt, get_underwriter_prompt
from dotenv import load_dotenv

load_dotenv()

llm = OpenAI(
    model="gpt-4o",
    api_key=os.getenv("OPENAI_API_KEY"),
    api_base="https://proxy.aiwall.org", 
    max_tokens=4096
)   
Settings.llm = llm

class SingleImageAnalyzerWorkflow(Workflow):
    @step
    async def analyze_image_step(self, ev: StartEvent) -> StopEvent:
        image_path = ev.get("image_path")
        category = ev.get("category") 
        survey_data = ev.get("survey_data")
        
        default_instruction = "סרוק את התמונה לאיתור חריגות, רטיבות, מצב תחזוקה, או סממני יוקרה."
        category_instructions = INSTRUCTIONS_MAP.get(category, default_instruction)

        dynamic_prompt = get_vision_prompt(category, survey_data, category_instructions)
        prompt_template = PromptTemplate(dynamic_prompt)
        image_doc = ImageDocument(image_path=image_path)
        
        response = await llm.astructured_predict(
            SurveyAnalysisResult, 
            prompt_template, 
            image_documents=[image_doc]
        )
        
        final_event = ImageAnalyzedEvent(image_category=category, analysis_result=response)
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
        response = await llm.astructured_predict(UnderwritingDecision, prompt_template)
        
        return StopEvent(result=response)