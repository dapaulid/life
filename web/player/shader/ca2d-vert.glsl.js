shaders["ca2d-vert"] = glsl`
//------------------------------------------------------------------------------
/**
 * @license
 * Copyright (c) Daniel Pauli <dapaulid@gmail.com>
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */
//------------------------------------------------------------------------------

//------------------------------------------------------------------------------
// attributes
//------------------------------------------------------------------------------
//
attribute vec2      a_position;
attribute vec2      a_cellCoord;

//------------------------------------------------------------------------------
// varyings
//------------------------------------------------------------------------------
//
varying vec2        v_cellCoord;

//------------------------------------------------------------------------------
// uniforms
//------------------------------------------------------------------------------
//
// view projection
uniform mat3        u_matrix; 
// how far the world is rolled, it wraps around; zero for the simulation
uniform vec2        u_offset;

//------------------------------------------------------------------------------
// main
//------------------------------------------------------------------------------
//
void main() {
	gl_Position = vec4((u_matrix * vec3(a_position, 1)).xy, 0, 1);
	v_cellCoord = a_cellCoord + u_offset;
}

`; // end vertex shader
//------------------------------------------------------------------------------
// end of file
