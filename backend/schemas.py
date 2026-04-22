from pydantic import BaseModel, Field
from typing import List, Literal
from llama_index.core.workflow import Event

class VisualAnchor(BaseModel):
    feature_type: str = Field(description="סוג העוגן, למשל: חלון ייחודי, ריצוף, דלת כניסה, צורת גג")
    description: str = Field(description="תיאור מפורט של העוגן שיעזור לזיהוי הנכס בעתיד במקרה של תביעה")

class PropertyGap(BaseModel):
    item_name: str = Field(description="הפריט שזוהה בתמונה, למשל: בריכה, פרגולה, סגירת חורף, מחסן")
    was_reported: bool = Field(description="האם הלקוח דיווח על הפריט הזה בשאלון המקורי שהועבר אליך. True אם כן, False אם לא")
    gap_description: str = Field(description="תיאור הפער במילים שלך, למשל: 'זוהתה פרגולה עשויה עץ בשטח הגינה שלא הוזכרה בשאלון'")
    confidence_score: float = Field(description="רמת הביטחון של הזיהוי הוויזואלי, מספר עשרוני בין 0.0 ל-1.0")
    represents_coverage_gap: bool = Field(description="True אם הפריט נמצא בתמונה אך לא דווח, ומהווה חשיפה ביטוחית ללקוח (תת-ביטוח) שדורשת הרחבת כיסוי")

class RiskAlert(BaseModel):
    alert_level: str = Field(description="רמת הסיכון: 'low', 'medium', 'high'")
    reason: str = Field(description="סיבת ההתראה, למשל: כתמי עובש קיצוניים, נכס נראה נטוש, כספת כבדה")

class SurveyAnalysisResult(BaseModel):
    is_image_clear: bool = Field(description="האם התמונה ברורה ומוארת מספיק לניתוח? True אם כן, False אם היא מטושטשת, חשוכה או חתוכה")
    traffic_light_status: str = Field(description="סטטוס חיתום סופי: 'green' (תקין), 'yellow' (פער קל), 'red' (סוקר נדרש/סירוב)")
    visual_anchors: List[VisualAnchor] = Field(default_factory=list)
    property_gaps: List[PropertyGap] = Field(default_factory=list)
    risk_alerts: List[RiskAlert] = Field(default_factory=list)
    summary: str = Field(description="סיכום מילולי קצר של ממצאי הניתוח עבור החתם/מנהל")

class UnderwritingDecision(BaseModel):
    fact_checking_reasoning: str = Field(description="חובה להתחיל כאן: פרט אך ורק את העובדות שעולות מדוח הסריקה לעומת הצהרת הלקוח. **כתוב בקיצור ובתמציתיות (עד 4 משפטים מקסימום).** אל תסיק מסקנות, רק עובדות.")
    final_risk_level: Literal["green", "yellow", "red"] = Field(description="צבע הרמזור הסופי של התיק. ירוק: תקין לגמרי. צהוב: פערים קלים. אדום: פער משמעותי, הונאה, או סיכון גבוה.")
    has_coverage_gap: bool = Field(description="True אם באחת התמונות זוהה נכס (כמו פרגולה/בריכה) שלא מופיע בהצהרת הלקוח, מה שיוצר מצב של תת-ביטוח.")
    underwriter_summary: str = Field(description="סיכום מנהלים קצר ותמציתי (עד 3 משפטים) המנמק את צבע הרמזור ואת הפערים שנמצאו.")

class ImageAnalyzedEvent(Event):
    image_category: str 
    analysis_result: SurveyAnalysisResult 

class CaseCreateRequest(BaseModel):
    customer_payload: dict