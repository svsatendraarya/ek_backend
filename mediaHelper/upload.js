// mediaHelper/upload.js

const { S3Client, PutObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");
const multer = require("multer");
require("dotenv").config();

// Initialize AWS S3 Client (v3)
const s3 = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
});

// Allowed image MIME types
const allowedMediaTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "video/mp4",
    "video/webm",
    "video/ogg",
];

// Upload File to S3 (Supports Images & Videos based on restriction)
const uploadFile = async (file, moduleName, onlyImages = false) => {
    try {
        if (!moduleName) throw new Error("Module name is required for structured file upload.");
        
        // Validate file type if only images are allowed
        if (onlyImages && !allowedMediaTypes.includes(file.mimetype)) {
            return { error: "Invalid file type. Only images (JPEG, PNG, WEBP, GIF) or videos (MP4, WEBM, OGG) are allowed." };
        }

        const fileName = `${moduleName}/${Date.now()}_${file.originalname}`;

        const params = {
            Bucket: process.env.AWS_S3_BUCKET_NAME,
            Key: fileName,
            Body: file.buffer,
            ContentType: file.mimetype,
        };

        await s3.send(new PutObjectCommand(params));
        return `https://${process.env.AWS_S3_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/${fileName}`;
    } catch (error) {
        console.error("S3 Upload Error:", error);
        return { error: "Failed to upload file to S3" };
    }
};

// Delete File from S3
const deleteFile = async (fileUrl) => {
    try {
        if (!fileUrl) return;

        const fileKey = fileUrl.split(".amazonaws.com/")[1];

        const deleteParams = {
            Bucket: process.env.AWS_S3_BUCKET_NAME,
            Key: fileKey,
        };

        await s3.send(new DeleteObjectCommand(deleteParams));
    } catch (error) {
        console.error("AWS S3 Delete Error:", error);
    }
};

// Configure Multer for memory storage
const storage = multer.memoryStorage();
const upload = multer({ storage }).any();
  

module.exports = { uploadFile, deleteFile, upload };
