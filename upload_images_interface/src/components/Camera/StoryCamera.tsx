import React, { useState, useRef, useCallback } from 'react';
import Webcam from 'react-webcam';
import { Box, Button, Typography, LinearProgress, CircularProgress, Paper, Alert } from '@mui/material';
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera';
import PhotoLibraryIcon from '@mui/icons-material/PhotoLibrary';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ReplayIcon from '@mui/icons-material/Replay';
import {type RoomCategory } from '../../types/types';
import { apiClient } from '../../api/apiClient';
import InfoIcon from '@mui/icons-material/Info';

interface StoryCameraProps {
  caseId: string;
  requiredRooms: RoomCategory[];
  onFinishAllRooms: () => void;
}
const ROOM_INSTRUCTIONS: Record<RoomCategory, string> = {
  "סלון": "דאג לצלם את כל חלל הסלון מזווית רחבה. הדלק תאורה כדי שהתמונה תהיה חדה.",
  "מטבח": "צלם את ארונות המטבח, השיש ומוצרי החשמל. ודא שתאורת החדר דולקת.",
  "חדרי שינה": "צלם את החדר כך שיראו את המיטות ואת מבנה החדר.",
  "דלת כניסה": "צלם את הדלת מבחוץ כך שניתן יהיה לראות את כל אזור הכניסה.",
  "מחסן": "פתח את דלת המחסן וצלם את התכולה שלו באור מלא ככל האפשר.",
  "פרגולה": "צלם את הפרגולה בשלמותה מזווית רחבה, רצוי באור יום.",
  "מרפסת": "צלם את שטח המרפסת, כולל סגירות חורף אם קיימות.",
  "גינה": "צלם את שטח הגינה במלואו, כולל בריכה או ג'קוזי אם קיימים.",
  "צילום הדירה מבחוץ": "עמוד במרחק שיאפשר לראות את כל חזית המבנה.",
  "כניסה לבניין": "צלם את לובי הכניסה, דלתות הבניין ואזור תיבות הדואר."
};
const dataURLtoFile = (dataurl: string, filename: string): File => {
  const arr = dataurl.split(',');
  const mime = arr[0].match(/:(.*?);/)?.[1] || 'image/jpeg';
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new File([u8arr], filename, { type: mime });
};

export const StoryCamera: React.FC<StoryCameraProps> = ({ caseId, requiredRooms, onFinishAllRooms }) => {
  const [currentRoomIndex, setCurrentRoomIndex] = useState(0);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  const webcamRef = useRef<Webcam>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentRoomName = requiredRooms[currentRoomIndex];
  const progressPercentage = (currentRoomIndex / requiredRooms.length) * 100;

  const capture = useCallback(() => {
    setErrorMessage(null);
    const imageSrc = webcamRef.current?.getScreenshot();
    if (imageSrc) {
      setCapturedImage(imageSrc);
    }
  }, [webcamRef]);

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setErrorMessage(null);
      const reader = new FileReader();
      reader.onloadend = () => {
        setCapturedImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const retake = () => {
    setCapturedImage(null);
    setErrorMessage(null);
  };

  const handleApproveAndUpload = async () => {
    if (!capturedImage) return;
    
    setIsUploading(true);
    setErrorMessage(null);
    
    try {
      const imageFile = dataURLtoFile(capturedImage, `room_${currentRoomIndex}.jpg`);
      const response = await apiClient.analyzeImage(caseId, currentRoomName, imageFile);
      
      if (response.status === 'success') {
        if (currentRoomIndex + 1 < requiredRooms.length) {
          setCurrentRoomIndex((prev) => prev + 1);
          setCapturedImage(null);
        } else {
          onFinishAllRooms();
        }
      } else {
        setErrorMessage(response.message || "שגיאה בניתוח התמונה.");
      }
    } catch (error: any) {
      console.error("Upload failed", error);
      setErrorMessage("אופס, משהו השתבש בהעלאת התמונה. ודא שהשרת פועל.");
    } finally {
      setIsUploading(false);
    }
  };

  // --- עיצוב כפתורים רספונסיבי ---
  const buttonStyle = {
    borderRadius: 50,
    // גודל משתנה לפי גודל המסך (מובייל מול מחשב)
    py: { xs: 1.5, md: 2 }, 
    px: { xs: 3, md: 5 },
    fontSize: { xs: '1rem', md: '1.2rem' },
    fontWeight: 'bold',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1.5,
    width: { xs: '100%', sm: 'auto' }, // במובייל הכפתור על כל הרוחב, במחשב נשאר בגודל טבעי
    '& .MuiButton-startIcon': { margin: 0 }
  };

  return (
    <Box sx={{ width: '100%', height: '100vh', display: 'flex', flexDirection: 'column', bgcolor: 'background.default' }}>
      
      {/* סרגל התקדמות והוראות (דומיננטי) */}
      <Box sx={{ 
        p: { xs: 2, md: 3 }, 
        bgcolor: '#5d3bff', // כחול כהה של המותג
        color: 'white',
        boxShadow: 3, 
        zIndex: 10,
        borderRadius: { xs: '0 0 24px 24px', md: '0' } // פינות מעוגלות כמו באפליקציות נייטיב
      }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
          <Typography variant="h5" sx={{ fontWeight: 'bold' }}>
            מצלם: {currentRoomName}
          </Typography>
          <Typography variant="body2" sx={{ opacity: 0.8, fontWeight: 'bold' }}>
            {currentRoomIndex + 1} / {requiredRooms.length}
          </Typography>
        </Box>
        
        <LinearProgress 
          variant="determinate" 
          value={progressPercentage} 
          sx={{ 
            height: 8, 
            borderRadius: 4, 
            mb: 2, 
            bgcolor: 'rgba(255,255,255,0.2)', 
            '& .MuiLinearProgress-bar': { bgcolor: '#ff325c' } 
          }} 
        />
        
        <Box sx={{ 
          display: 'flex', 
          alignItems: 'flex-start', 
          gap: 1.5, 
          bgcolor: 'rgba(255,255,255,0.1)', 
          p: 1.5, 
          borderRadius: 3 
        }}>
          <InfoIcon sx={{ color: '#ffc107', mt: 0.5 }} />
          <Typography variant="body1" sx={{ lineHeight: 1.4, fontSize: { xs: '1rem', md: '1.1rem' } }}>
            {ROOM_INSTRUCTIONS[currentRoomName]}
          </Typography>
        </Box>
      </Box>

      {/* אזור המצלמה - עכשיו רספונסיבי לחלוטין! */}
      <Box sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', p: 2 }}>
        
        {errorMessage && (
          <Alert severity="error" sx={{ width: '100%', maxWidth: '700px', mb: 2 }}>
            {errorMessage}
          </Alert>
        )}

        {isUploading ? (
          <Box sx={{ textAlign: 'center' }}>
            <CircularProgress color="secondary" size={60} thickness={4} />
            <Typography variant="h6" sx={{ mt: 3, color: 'text.primary', fontWeight: 'bold' }}>
              ה-AI סורק את ה{currentRoomName}...
            </Typography>
          </Box>
        ) : !capturedImage ? (
          <Paper elevation={4} sx={{ 
            overflow: 'hidden', 
            borderRadius: 4, 
            width: '100%', 
            // הנה קסם הרספונסיביות: מתרחב עד 700 פיקסלים במסך מחשב
            maxWidth: { xs: '100%', sm: '500px', md: '700px' }, 
            bgcolor: 'black' 
          }}>
            <Webcam
              audio={false}
              ref={webcamRef}
              screenshotFormat="image/jpeg"
              videoConstraints={{ facingMode: "environment" }}
              style={{ width: '100%', height: 'auto', display: 'block' }}
            />
          </Paper>
        ) : (
          <Paper elevation={4} sx={{ 
            overflow: 'hidden', 
            borderRadius: 4, 
            width: '100%', 
            maxWidth: { xs: '100%', sm: '500px', md: '700px' } 
          }}>
            <img src={capturedImage} alt="תצוגה מקדימה" style={{ width: '100%', height: 'auto', display: 'block' }} />
          </Paper>
        )}
      </Box>

      {/* אזור הכפתורים */}
      {!isUploading && (
        <Box sx={{ 
          p: 3, 
          bgcolor: 'background.paper', 
          display: 'flex', 
          flexDirection: 'column', 
          alignItems: 'center', 
          gap: 2, 
          borderTop: '1px solid #eee' 
        }}>
          
          {!capturedImage ? (
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', justifyContent: 'center', width: '100%' }}>
              <Button 
                variant="contained" 
                color="primary" 
                onClick={capture}
                sx={buttonStyle}
                startIcon={<PhotoCameraIcon />}
              >
                צלם תמונה
              </Button>
              
              <Button 
                variant="outlined" 
                color="primary" 
                onClick={() => fileInputRef.current?.click()}
                sx={buttonStyle}
                startIcon={<PhotoLibraryIcon />}
              >
                העלה מהגלריה
              </Button>
              
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                ref={fileInputRef}
                onChange={handleFileUpload}
              />
            </Box>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, width: '100%', maxWidth: { xs: '100%', sm: '400px' } }}>
              <Button 
                variant="contained" 
                color="primary" 
                onClick={handleApproveAndUpload}
                sx={buttonStyle}
                startIcon={<CheckCircleIcon />}
              >
                נראה מעולה, המשך!
              </Button>
              <Button 
                variant="outlined" 
                color="secondary" 
                onClick={retake}
                sx={buttonStyle}
                startIcon={<ReplayIcon />}
              >
                צילמתי בטעות, נסה שוב
              </Button>
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
};