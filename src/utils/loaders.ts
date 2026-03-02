/**
 * Generates a customizable Skeleton Component
 * @param {Object} props - Styling options
 * @param {string} props.width - Total width (e.g., '100%', '300px')
 * @param {string} props.height - Height of the main element
 * @param {string|null} props.maxHeight - Optional max height to prevent excessive size
 * @param {string} props.borderRadius - Corner radius (e.g., '8px', '50%')
 * @param {string} props.baseColor - Primary background color
 * @param {string} props.highlightColor - The shimmer/glow color
 * @param {number} props.speed - Animation duration in seconds
 */

export const createSkeleton = ({
  width = '100%',
  height = '20px',
  maxHeight = 'none',
  borderRadius = '8px',
  baseColor = '#e8e8e8',
  highlightColor = '#f2f2f2',
  speed = 1.3, // Slower speed feels more intentional and "calm"
} = {}) => {
  const id = `premium-skel-${Math.random().toString(36).substr(2, 9)}`;

  return `
    <div id="${id}" class="skeleton-element">
      <style>
        #${id} {
          position: relative;
          overflow: hidden;
          width: ${width};
          height: ${height};
          background-color: ${baseColor};
          border-radius: ${borderRadius};
          max-height: ${maxHeight};
        }

        #${id}::after {
          content: "";
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          /* 45-degree glint for a more dynamic look */
          background-image: linear-gradient(
            90deg, 
            rgba(255,255,255, 0) 0%, 
            ${highlightColor} 50%, 
            rgba(255,255,255, 0) 100%
          );
          transform: translateX(-100%);
          animation: premium-shimmer ${speed}s cubic-bezier(0.4, 0, 0.2, 0.4) infinite;
        }
        #holder{
          animation: premium-shimmer ${speed}s cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }

        @keyframes premium-shimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
      </style>
    </div>
  `;
};
