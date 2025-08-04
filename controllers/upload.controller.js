const asyncHandler = require('../utils/asyncHandler');
const CustomError = require('../utils/CustomError');

const uploadFile = asyncHandler(async (req, res, next) => {
    if (!req.file) {
        return next(new CustomError('No file uploaded.', 400));
    }
    
    const developmentFilePath = `/uploads/${req.body.type || 'general'}/${req.file.originalname}`;
    
    console.log(`[File Upload MOCK]: Pretending to save file to a permanent location at: ${developmentFilePath}`);

    res.status(200).json({
        success: true,
        message: 'File uploaded successfully (mocked).',
        data: {
            filePath: developmentFilePath
        }
    });
});

module.exports = {
  uploadFile,
};