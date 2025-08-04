const multer = require('multer');
const path = require('path');

// Configure multer storage. We'll store it in memory for immediate processing.
const storage = multer.memoryStorage();

// Middleware to handle single file upload with the field name 'file'
const upload = multer({
    storage: storage,
    fileFilter: (req, file, cb) => {
        // Accept only csv files
        if (path.extname(file.originalname).toLowerCase() !== '.csv') {
            return cb(new Error('Only .csv files are allowed!'), false);
        }
        cb(null, true);
    },
    limits: {
        fileSize: 1024 * 1024 * 2 // 2MB file size limit
    }
});

module.exports = upload;
