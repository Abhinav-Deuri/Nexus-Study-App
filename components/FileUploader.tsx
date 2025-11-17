
import React, { useRef } from 'react';
import { CheckCircleIcon } from './Icons';

interface FileUploaderProps {
  title: string;
  icon: React.ReactNode;
  onFileUpload: (files: FileList) => void;
  uploadedFiles?: File[];
  multiple?: boolean;
  acceptedFileTypes: string;
}

const FileUploader: React.FC<FileUploaderProps> = ({ title, icon, onFileUpload, uploadedFiles = [], multiple = false, acceptedFileTypes }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const hasFiles = uploadedFiles.length > 0;

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      onFileUpload(event.target.files);
      // Reset input value to allow re-uploading the same file
      event.target.value = '';
    }
  };

  const handleClick = () => {
    inputRef.current?.click();
  };

  return (
    <div className="bg-slate-900/70 p-4 rounded-lg border border-slate-700">
      <div className="flex items-center mb-3">
        {icon}
        <h3 className="ml-3 text-lg font-semibold text-white">{title}</h3>
      </div>
      {hasFiles ? (
        <div className="space-y-2">
          {uploadedFiles.map((file, index) => (
            <div key={index} className="flex items-center bg-slate-800 p-2 rounded-md">
              <CheckCircleIcon className="h-5 w-5 text-green-500 mr-2 flex-shrink-0" />
              <span className="text-sm text-gray-300 truncate" title={file.name}>{file.name}</span>
            </div>
          ))}
           {multiple && (
             <button
                onClick={handleClick}
                className="w-full mt-2 text-sm text-center py-2 px-4 bg-blue-600/50 hover:bg-blue-600/80 text-white font-semibold rounded-md transition-colors"
             >
                Add more files...
             </button>
           )}
        </div>
      ) : (
        <div
          onClick={handleClick}
          className="border-2 border-dashed border-slate-600 hover:border-blue-500 rounded-lg p-6 text-center cursor-pointer transition-colors"
        >
          <p className="text-sm text-slate-400">
            Drag & drop files or click to upload
          </p>
        </div>
      )}
      <input
        type="file"
        ref={inputRef}
        onChange={handleFileChange}
        className="hidden"
        accept={acceptedFileTypes}
        multiple={multiple}
      />
    </div>
  );
};

export default FileUploader;
